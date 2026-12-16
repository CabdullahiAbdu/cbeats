package main

import (
	"context"
	"log"
	"os"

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

	if len(os.Args) < 2 {
		log.Fatalf("Usage: go run ./cmd/tools/run_sql <sql_query>")
	}
	query := os.Args[1]

	_, err = db.Pool.Exec(ctx, query)
	if err != nil {
		log.Fatalf("Query failed: %v", err)
	}

	log.Println("Query executed successfully")
}
