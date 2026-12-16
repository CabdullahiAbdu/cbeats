package main

import (
	"context"
	"log"
	"os"

	"github.com/cbeats/platform/internal/config"
	"github.com/cbeats/platform/internal/database"
)

func main() {
	if len(os.Args) < 2 {
		log.Fatal("Usage: go run ./cmd/migrate <path-to-migration.sql>")
	}
	migrationPath := os.Args[1]

	ctx := context.Background()
	provider := config.NewEnvProvider("../../env/.env", "env/.env")
	dbURL := provider.MustGet(ctx, "DATABASE_URL")

	db, err := database.Connect(ctx, dbURL)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	sqlBytes, err := os.ReadFile(migrationPath)
	if err != nil {
		log.Fatal(err)
	}

	_, err = db.Pool.Exec(ctx, string(sqlBytes))
	if err != nil {
		log.Fatal(err)
	}

	log.Printf("Migration %s applied successfully!", migrationPath)
}
