package main

import (
	"context"
	"fmt"
	"log"

	"github.com/cbeats/platform/internal/config"
	"github.com/cbeats/platform/internal/database"
)

func main() {
	ctx := context.Background()
	provider := config.NewEnvProvider("../../../env/.env", "../../env/.env", "env/.env")
	c := config.Load(ctx, provider)

	db, err := database.Connect(ctx, c.DatabaseURL)
	if err != nil {
		log.Fatalf("Failed to connect to db: %v", err)
	}
	defer db.Close()

	var id, original, encrypted string
	err = db.Pool.QueryRow(ctx, "SELECT id, original_size, encrypted_size FROM vault_objects ORDER BY created_at DESC LIMIT 1").Scan(&id, &original, &encrypted)
	if err != nil {
		log.Fatalf("Query failed: %v", err)
	}

	fmt.Printf("File ID: %s, Original Size: %s, Encrypted Size: %s\n", id, original, encrypted)
}
