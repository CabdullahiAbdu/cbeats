package config

import (
	"context"
	"fmt"
)

// SecretProvider defines the contract for fetching secrets.
// This prevents direct os.Getenv() calls and allows seamless swapping
// between local .env files and Enterprise Vaults (Infisical, AWS, Doppler).
type SecretProvider interface {
	Get(ctx context.Context, key string) (string, error)
	MustGet(ctx context.Context, key string) string
}

// Config holds the application configuration loaded via the SecretProvider.
type Config struct {
	DatabaseURL       string
	SupabaseURL       string
	SupabaseAnonKey   string
	SupabaseJWTSecret string
	Port              string
	AllowedOrigins    string
	FrontendURL       string

	// Cloudflare R2 / AWS S3
	R2AccountID       string
	R2AccessKeyID     string
	R2SecretAccessKey string
	R2BucketName      string
}

// Load fetches all required application secrets via the provider.
func Load(ctx context.Context, provider SecretProvider) *Config {
	return &Config{
		DatabaseURL:       provider.MustGet(ctx, "DATABASE_URL"),
		SupabaseURL:       provider.MustGet(ctx, "SUPABASE_URL"),
		SupabaseAnonKey:   provider.MustGet(ctx, "SUPABASE_ANON_KEY"),
		SupabaseJWTSecret: provider.MustGet(ctx, "SUPABASE_JWT_SECRET"),

		R2AccountID:       provider.MustGet(ctx, "R2_ACCOUNT_ID"),
		R2AccessKeyID:     provider.MustGet(ctx, "R2_ACCESS_KEY_ID"),
		R2SecretAccessKey: provider.MustGet(ctx, "R2_SECRET_ACCESS_KEY"),
		R2BucketName:      provider.MustGet(ctx, "R2_BUCKET_NAME"),

		// Default to port 4000 and local dev origins if not specified
		Port:           getOptional(ctx, provider, "PORT", "4000"),
		AllowedOrigins: getOptional(ctx, provider, "ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173"),
		FrontendURL:    getOptional(ctx, provider, "FRONTEND_URL", "http://localhost:3000"),
	}
}

func getOptional(ctx context.Context, provider SecretProvider, key, fallback string) string {
	val, err := provider.Get(ctx, key)
	if err != nil || val == "" {
		return fallback
	}
	return val
}

// SecretNotFoundError is returned when a secret is missing
type SecretNotFoundError struct {
	Key string
}

func (e *SecretNotFoundError) Error() string {
	return fmt.Sprintf("secret not found: %s", e.Key)
}
