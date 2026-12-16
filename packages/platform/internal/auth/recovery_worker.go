package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/cbeats/platform/internal/config"
)

// StartRecoveryWorker polls the database for matured recovery requests and sends the Supabase magic link.
func StartRecoveryWorker(ctx context.Context, repo *Repository, cfg *config.Config) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	log.Println("Recovery worker started.")

	for {
		select {
		case <-ctx.Done():
			log.Println("Recovery worker stopped.")
			return
		case <-ticker.C:
			processMaturedRecoveries(ctx, repo, cfg)
		}
	}
}

func processMaturedRecoveries(ctx context.Context, repo *Repository, cfg *config.Config) {
	pending, err := repo.GetMaturedRecoveries(ctx)
	if err != nil {
		log.Printf("Recovery worker error fetching matured recoveries: %v", err)
		return
	}

	for _, user := range pending {
		if err := triggerSupabaseMagicLink(user.Email, cfg); err != nil {
			log.Printf("Failed to send magic link to %s: %v", user.Email, err)
			continue
		}

		if err := repo.MarkRecoveryLinkSent(ctx, user.Email); err != nil {
			log.Printf("Failed to mark recovery link as sent for %s: %v", user.Email, err)
		}

		// Token stays in DB until /complete so that /keys can still auth-gate!
		log.Printf("[RECOVERY ALARM] Magic link sent successfully for recovery: %s", user.Email)
	}
}

func triggerSupabaseMagicLink(email string, cfg *config.Config) error {
	supabaseURL := cfg.SupabaseURL
	supabaseAnonKey := cfg.SupabaseAnonKey

	if supabaseURL == "" || supabaseAnonKey == "" {
		return fmt.Errorf("SUPABASE_URL or SUPABASE_ANON_KEY not set")
	}

	payload := map[string]interface{}{
		"email": email,
	}
	payloadBytes, _ := json.Marshal(payload)

	// In Supabase, the endpoint for sending a reset password email is /auth/v1/recover
	req, err := http.NewRequest(http.MethodPost, supabaseURL+"/auth/v1/recover", bytes.NewBuffer(payloadBytes))
	if err != nil {
		return err
	}

	req.Header.Set("apikey", supabaseAnonKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		var errData map[string]interface{}
		json.NewDecoder(resp.Body).Decode(&errData)
		return fmt.Errorf("Supabase error: %v", errData)
	}

	return nil
}
