package auth

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"time"

	"github.com/cbeats/platform/internal/config"
	"github.com/cbeats/platform/internal/middleware"
)

// InitUserRequest defines the JSON payload sent by the frontend after a successful Supabase signup.
type InitUserRequest struct {
	Email               string `json:"email"`
	X25519PublicKey     string `json:"x25519_public_key"`
	MLKEMPublicKey      string `json:"mlkem_public_key"`
	EncryptedPKPassword string `json:"encrypted_pk_password"`
	EncryptedPKMnemonic string `json:"encrypted_pk_mnemonic"`
}

// Handler groups all auth-related HTTP endpoints.
type Handler struct {
	repo   *Repository
	config *config.Config
}

// NewHandler creates a new HTTP handler for auth routes.
func NewHandler(repo *Repository, cfg *config.Config) *Handler {
	return &Handler{repo: repo, config: cfg}
}

// HandleLogin proxies the login to Supabase and returns the encrypted Master Key components.
func (h *Handler) HandleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	var payload struct {
		Email    string `json:"email"`
		Password string `json:"password"` // This is the authHash from the frontend
	}

	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, `{"error":"invalid json payload"}`, http.StatusBadRequest)
		return
	}

	supabaseURL := h.config.SupabaseURL
	supabaseAnonKey := h.config.SupabaseAnonKey

	if supabaseURL == "" || supabaseAnonKey == "" {
		log.Println("CRITICAL: SUPABASE_URL or SUPABASE_ANON_KEY not set")
		http.Error(w, `{"error":"server configuration error"}`, http.StatusInternalServerError)
		return
	}

	loginPayload := map[string]interface{}{
		"email":    payload.Email,
		"password": payload.Password,
	}
	payloadBytes, _ := json.Marshal(loginPayload)

	req, _ := http.NewRequest(http.MethodPost, supabaseURL+"/auth/v1/token?grant_type=password", bytes.NewBuffer(payloadBytes))
	req.Header.Set("apikey", supabaseAnonKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Supabase API error: %v", err)
		http.Error(w, `{"error":"failed to reach auth provider"}`, http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		var errData map[string]interface{}
		bodyBytes, _ := io.ReadAll(resp.Body)
		log.Printf("Supabase Login Error Body: %s", string(bodyBytes))
		json.Unmarshal(bodyBytes, &errData)
		errMsg := "invalid credentials"
		if msg, ok := errData["error_description"].(string); ok {
			errMsg = msg
		} else if msg, ok := errData["msg"].(string); ok {
			errMsg = msg
		} else if msg, ok := errData["message"].(string); ok {
			errMsg = msg
		}
		http.Error(w, fmt.Sprintf(`{"error":"%s"}`, errMsg), http.StatusUnauthorized)
		return
	}

	var sbResponse struct {
		AccessToken string `json:"access_token"`
		User        struct {
			ID string `json:"id"`
		} `json:"user"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&sbResponse); err != nil {
		log.Printf("Error decoding supabase login response: %v", err)
		http.Error(w, `{"error":"invalid response from auth provider"}`, http.StatusInternalServerError)
		return
	}

	// Login successful, fetch user's crypto keys from our DB
	keys, err := h.repo.GetUserKeysByEmail(r.Context(), payload.Email)
	if err != nil {
		log.Printf("Error fetching keys for email %s: %v", payload.Email, err)
		http.Error(w, `{"error":"failed to load user vault keys"}`, http.StatusInternalServerError)
		return
	}

	responsePayload := map[string]interface{}{
		"status": "success",
		"token":  sbResponse.AccessToken,
		"user": map[string]interface{}{
			"id": sbResponse.User.ID,
		},
		"keys": keys,
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(responsePayload)
}

// HandleSignup registers a new user in Supabase and saves their crypto keys.
// This is an unauthenticated endpoint serving as a secure proxy.
func (h *Handler) HandleSignup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	var payload struct {
		Email               string `json:"email"`
		Password            string `json:"password"` // This is the authHash from the frontend
		Username            string `json:"username"`
		X25519PublicKey     string `json:"x25519_public_key"`
		MLKEMPublicKey      string `json:"mlkem_public_key"`
		EncryptedPKPassword string `json:"encrypted_pk_password"`
		EncryptedPKMnemonic string `json:"encrypted_pk_mnemonic"`
	}

	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, `{"error":"invalid json payload"}`, http.StatusBadRequest)
		return
	}

	// 1. Supabase Signup via REST
	supabaseURL := h.config.SupabaseURL
	supabaseAnonKey := h.config.SupabaseAnonKey

	if supabaseURL == "" || supabaseAnonKey == "" {
		log.Println("CRITICAL: SUPABASE_URL or SUPABASE_ANON_KEY not set")
		http.Error(w, `{"error":"server configuration error"}`, http.StatusInternalServerError)
		return
	}

	signupPayload := map[string]interface{}{
		"email":    payload.Email,
		"password": payload.Password,
		"data": map[string]string{
			"username": payload.Username,
		},
	}
	payloadBytes, _ := json.Marshal(signupPayload)

	req, _ := http.NewRequest(http.MethodPost, supabaseURL+"/auth/v1/signup", bytes.NewBuffer(payloadBytes))
	req.Header.Set("apikey", supabaseAnonKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Supabase API error: %v", err)
		http.Error(w, `{"error":"failed to reach auth provider"}`, http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		var errData map[string]interface{}
		json.NewDecoder(resp.Body).Decode(&errData)
		errMsg := "auth failed"
		if msg, ok := errData["msg"].(string); ok {
			errMsg = msg
		} else if msg, ok := errData["message"].(string); ok {
			errMsg = msg
		}
		http.Error(w, fmt.Sprintf(`{"error":"%s"}`, errMsg), resp.StatusCode)
		return
	}

	var sbResponse struct {
		User struct {
			ID string `json:"id"`
		} `json:"user"`
		Session *struct {
			AccessToken string `json:"access_token"`
		} `json:"session"`
		ID string `json:"id"`
	}

	bodyBytes, _ := io.ReadAll(resp.Body)
	if err := json.Unmarshal(bodyBytes, &sbResponse); err != nil {
		log.Printf("Error decoding supabase response: %v", err)
		http.Error(w, `{"error":"invalid response from auth provider"}`, http.StatusInternalServerError)
		return
	}

	userID := sbResponse.User.ID
	if userID == "" {
		userID = sbResponse.ID
	}

	// 2. Store Crypto Keys in Database
	initReq := InitUserRequest{
		Email:               payload.Email,
		X25519PublicKey:     payload.X25519PublicKey,
		MLKEMPublicKey:      payload.MLKEMPublicKey,
		EncryptedPKPassword: payload.EncryptedPKPassword,
		EncryptedPKMnemonic: payload.EncryptedPKMnemonic,
	}

	if err := h.repo.InitUser(r.Context(), userID, initReq); err != nil {
		log.Printf("Error initializing user %s: %v", userID, err)
		http.Error(w, `{"error":"failed to initialize user profile"}`, http.StatusInternalServerError)
		return
	}

	// 3. Return success with token
	token := ""
	if sbResponse.Session != nil {
		token = sbResponse.Session.AccessToken
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"token":  token,
	})
}

// HandleRecoveryInitiate sets a recovery delay timer and sends the mock alarm email.
func (h *Handler) HandleRecoveryInitiate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	var payload struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, `{"error":"invalid json"}`, http.StatusBadRequest)
		return
	}

	if payload.Email == "" {
		http.Error(w, `{"error":"email required"}`, http.StatusBadRequest)
		return
	}

	// Generate a cryptographically secure cancel token
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		log.Printf("CRITICAL: failed to generate random recovery token: %v", err)
		http.Error(w, `{"error":"internal server error"}`, http.StatusInternalServerError)
		return
	}
	cancelToken := "cancel_" + hex.EncodeToString(tokenBytes)

	// Dev: 1 Minute. Production: 1 Hour
	delay := 1 * time.Minute
	unlocksAt := time.Now().Add(delay)

	err := h.repo.SetRecoveryStatus(r.Context(), payload.Email, unlocksAt, cancelToken)
	if err != nil {
		log.Printf("Failed to set recovery status for %s: %v", payload.Email, err)
		http.Error(w, `{"error":"internal server error"}`, http.StatusInternalServerError)
		return
	}

	// Mock Alarm Email
	log.Printf("=================================================================")
	log.Printf("[ALARM EMAIL] Password Recovery Initiated for: %s", payload.Email)
	log.Printf("If this wasn't you, CANCEL it immediately:")
	log.Printf("%s/recovery/cancel?token=%s", h.config.FrontendURL, cancelToken)
	log.Printf("Otherwise, your Supabase reset link will arrive in %v.", delay)
	log.Printf("=================================================================")

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"success", "message":"Recovery initiated. Please check your email."}`))
}

// HandleRecoveryCancel cancels the recovery state using the cancel token.
func (h *Handler) HandleRecoveryCancel(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	token := r.URL.Query().Get("token")
	if token == "" {
		http.Error(w, `{"error":"missing token"}`, http.StatusBadRequest)
		return
	}

	if err := h.repo.CancelRecovery(r.Context(), token); err != nil {
		log.Printf("Failed to cancel recovery for token %s: %v", token, err)
		http.Error(w, `{"error":"invalid or expired token"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"success", "message":"Recovery cancelled."}`))
}

// HandleRecoveryKeys fetches the encrypted mnemonic key for unwrapping during recovery.
// MUST be auth-gated!
func (h *Handler) HandleRecoveryKeys(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	userID, ok := middleware.GetUserID(r.Context())
	if !ok || userID == "" {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}

	// 1. Check State & Delay
	state, err := h.repo.GetRecoveryStateByUserID(r.Context(), userID)
	if err != nil {
		http.Error(w, `{"error":"failed to fetch recovery state"}`, http.StatusInternalServerError)
		return
	}

	if state.UnlocksAt == nil || state.CancelToken == nil {
		http.Error(w, `{"error":"no pending recovery found"}`, http.StatusForbidden)
		return
	}

	if time.Now().Before(*state.UnlocksAt) {
		http.Error(w, `{"error":"recovery still locked, please wait"}`, http.StatusForbidden)
		return
	}

	// 2. Fetch Keys
	keys, err := h.repo.GetUserKeysByUserID(r.Context(), userID)
	if err != nil {
		http.Error(w, `{"error":"failed to fetch user keys"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "success",
		"keys":   keys,
	})
}

// HandleRecoveryComplete receives the new Wrap 1 and clears the recovery state.
// MUST be auth-gated!
func (h *Handler) HandleRecoveryComplete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	userID, ok := middleware.GetUserID(r.Context())
	if !ok || userID == "" {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}

	var payload struct {
		EncryptedPKPassword string `json:"encrypted_pk_password"`
		NewAuthHash         string `json:"new_auth_hash"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, `{"error":"invalid json"}`, http.StatusBadRequest)
		return
	}
	if payload.EncryptedPKPassword == "" || payload.NewAuthHash == "" {
		http.Error(w, `{"error":"missing required fields"}`, http.StatusBadRequest)
		return
	}

	// 1. Update Supabase Password
	supabaseURL := h.config.SupabaseURL
	// We can update the user using the USER'S token! Since this endpoint is auth-gated, we have the user's token in the Authorization header!
	authHeader := r.Header.Get("Authorization")
	
	updatePayload := map[string]interface{}{
		"password": payload.NewAuthHash,
	}
	payloadBytes, _ := json.Marshal(updatePayload)
	reqSupabase, _ := http.NewRequest(http.MethodPut, supabaseURL+"/auth/v1/user", bytes.NewBuffer(payloadBytes))
	reqSupabase.Header.Set("Authorization", authHeader)
	reqSupabase.Header.Set("apikey", h.config.SupabaseAnonKey)
	reqSupabase.Header.Set("Content-Type", "application/json")
	
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqSupabase)
	if err != nil || resp.StatusCode >= 400 {
		log.Printf("Failed to update Supabase password: %v", err)
		http.Error(w, `{"error":"failed to update supabase password"}`, http.StatusInternalServerError)
		return
	}
	resp.Body.Close()

	// 2. Update Neon DB Wrap 1
	if err := h.repo.CompleteRecoveryByUserID(r.Context(), userID, payload.EncryptedPKPassword); err != nil {
		log.Printf("Failed to complete recovery for user %s: %v", userID, err)
		http.Error(w, `{"error":"failed to update keys"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"success", "message":"Recovery complete."}`))
}
