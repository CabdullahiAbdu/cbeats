package main

import (
	"context"
	"fmt"
	"log"
	"net/http"

	"github.com/MicahParks/keyfunc/v2"
	"github.com/cbeats/platform/internal/auth"
	"github.com/cbeats/platform/internal/config"
	"github.com/cbeats/platform/internal/database"
	"github.com/cbeats/platform/internal/middleware"
	"github.com/cbeats/platform/internal/storage"
	"github.com/cbeats/platform/internal/upload"
	"github.com/cbeats/platform/internal/vault"
)

func main() {
	ctx := context.Background()

	// 1. Enterprise Configuration Load
	// In production, we swap this for config.NewInfisicalProvider(...)
	// For local dev, we point it to the .env file two folders up
	provider := config.NewEnvProvider("../../env/.env")
	cfg := config.Load(ctx, provider)

	log.Println("Configuration loaded securely.")
	// Security: Only log the prefix of the database URL to avoid leaking credentials in plain text.
	dbPreview := cfg.DatabaseURL
	if len(dbPreview) > 15 {
		dbPreview = dbPreview[:15] + "..."
	}
	log.Printf("Target Database: %s", dbPreview)

	// 2. Initialize Database Connection Pool
	db, err := database.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("CRITICAL: Failed to connect to database: %v", err)
	}
	defer db.Close()

	// 3. Setup HTTP Router (Mux)
	mux := http.NewServeMux()

	// 4. Initialize Handlers
	authRepo := auth.NewRepository(db)
	authHandler := auth.NewHandler(authRepo, cfg)

	// 5. Register Public Endpoints
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		// Perform a real ping to the database to ensure we are truly healthy.
		if err := db.Pool.Ping(r.Context()); err != nil {
			log.Printf("Health check failed (DB unreachable): %v", err)
			http.Error(w, `{"status":"error", "message":"Database connection lost"}`, http.StatusServiceUnavailable)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"ok", "message":"CBeats Monolith is running", "database":"connected"}`))
	})

	// Unauthenticated Auth Endpoint: Login via Go Backend Proxy
	mux.HandleFunc("/api/auth/login", authHandler.HandleLogin)
	
	// Unauthenticated Auth Endpoint: Signup via Go Backend Proxy
	mux.HandleFunc("/api/auth/signup", authHandler.HandleSignup)

	// Unauthenticated Recovery Endpoints
	mux.HandleFunc("/api/auth/recovery/initiate", authHandler.HandleRecoveryInitiate)
	mux.HandleFunc("/api/auth/recovery/cancel", authHandler.HandleRecoveryCancel)

	// 5.5 Start Background Workers
	go auth.StartRecoveryWorker(ctx, authRepo, cfg)

	// 6. Fetch JWKS Public Keys from Supabase (Big Tech Standard)
	jwksURL := fmt.Sprintf("%s/auth/v1/.well-known/jwks.json", cfg.SupabaseURL)
	options := keyfunc.Options{
		RequestFactory: func(ctx context.Context, url string) (*http.Request, error) {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
			if err != nil {
				return nil, err
			}
			req.Header.Set("apikey", cfg.SupabaseAnonKey)
			return req, nil
		},
	}
	jwks, err := keyfunc.Get(jwksURL, options)
	if err != nil {
		log.Fatalf("CRITICAL: Failed to fetch JWKS from Supabase (%s): %v", jwksURL, err)
	}

	// Register Protected Endpoints
	authMiddleware := middleware.RequireAuth(jwks)
	
	mux.Handle("/api/auth/recovery/keys", authMiddleware(http.HandlerFunc(authHandler.HandleRecoveryKeys)))
	mux.Handle("/api/auth/recovery/complete", authMiddleware(http.HandlerFunc(authHandler.HandleRecoveryComplete)))

	// 6.5 Setup Upload Module
	r2Storage, err := storage.NewR2Storage(ctx, cfg)
	if err != nil {
		log.Fatalf("CRITICAL: Failed to initialize R2 storage: %v", err)
	}
	uploadRepo := upload.NewRepository(db)
	uploadHandler := upload.NewHandler(uploadRepo, r2Storage)
	vaultRepo := vault.NewRepository(db)
	vaultHandler := vault.NewHandler(vaultRepo, uploadRepo, r2Storage)

	mux.Handle("/api/upload/presign", authMiddleware(http.HandlerFunc(uploadHandler.HandlePresign)))
	mux.Handle("/api/upload/batch", authMiddleware(http.HandlerFunc(uploadHandler.HandleBatchPresign)))
	mux.Handle("/api/upload/finalize", authMiddleware(http.HandlerFunc(uploadHandler.HandleFinalize)))
	mux.Handle("/api/vault/folders", authMiddleware(http.HandlerFunc(uploadHandler.HandleCreateFolder)))
	mux.Handle("/api/vault", authMiddleware(http.HandlerFunc(vaultHandler.HandleGetVaultObjects)))
	mux.Handle("GET /api/vault/{id}/download", authMiddleware(http.HandlerFunc(vaultHandler.HandleDownload)))
	mux.Handle("/api/stream/presign-batch", authMiddleware(http.HandlerFunc(vaultHandler.HandleStreamBatchPresign)))

	// 7. Wrap with Global Middlewares (Google Standard Pattern)
	// The Logger middleware wraps the entire router to trace every incoming request.
	// We also apply CORS middleware to allow requests from the configured frontend origins.
	handler := middleware.CORS(cfg.AllowedOrigins, middleware.Logger(mux))

	// 8. Start Server
	addr := fmt.Sprintf(":%s", cfg.Port)
	log.Printf("Starting Server on %s", addr)
	
	if err := http.ListenAndServe(addr, handler); err != nil {
		log.Fatalf("Server crashed: %v", err)
	}
}
