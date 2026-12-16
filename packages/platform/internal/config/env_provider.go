package config

import (
	"context"
	"log"
	"os"

	"github.com/joho/godotenv"
)

// EnvProvider implements SecretProvider by reading from local environment
// variables or a .env file. Used strictly for local development.
type EnvProvider struct{}

// NewEnvProvider initializes the environment by loading the given .env files.
func NewEnvProvider(filenames ...string) *EnvProvider {
	// Attempt to load .env files, but don't fail if they don't exist
	// (e.g. if env vars are injected directly by docker-compose)
	err := godotenv.Load(filenames...)
	if err != nil {
		log.Printf("Info: No .env file loaded (or missing file). Relying on system environment.")
	}
	return &EnvProvider{}
}

func (p *EnvProvider) Get(ctx context.Context, key string) (string, error) {
	val := os.Getenv(key)
	if val == "" {
		return "", &SecretNotFoundError{Key: key}
	}
	return val, nil
}

func (p *EnvProvider) MustGet(ctx context.Context, key string) string {
	val, err := p.Get(ctx, key)
	if err != nil {
		log.Fatalf("CRITICAL: Failed to load required secret: %s", key)
	}
	return val
}
