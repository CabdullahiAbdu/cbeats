package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/cbeats/platform/internal/config"
	"github.com/cbeats/platform/internal/database"
)

func main() {
	ctx := context.Background()
	provider := config.NewEnvProvider("../../../env/.env", "../../env/.env", "env/.env")
	c := config.Load(ctx, provider)

	db, err := database.Connect(ctx, c.DatabaseURL)
	if err != nil {
		log.Fatalf("Failed to connect: %v", err)
	}
	defer db.Close()

	// Query last 30 minutes of vault_objects
	rows, err := db.Pool.Query(ctx, `
		SELECT id, object_type, parent_id, created_at 
		FROM vault_objects 
		WHERE created_at > NOW() - INTERVAL '30 minutes'
		ORDER BY created_at ASC
	`)
	if err != nil {
		log.Fatalf("Query failed: %v", err)
	}
	defer rows.Close()

	fmt.Println("Recent Vault Objects:")
	for rows.Next() {
		var id, objType string
		var parentID *string
		var createdAt time.Time
		if err := rows.Scan(&id, &objType, &parentID, &createdAt); err != nil {
			log.Fatal(err)
		}
		pID := "NULL"
		if parentID != nil {
			pID = *parentID
		}
		fmt.Printf("ID: %s | Type: %s | Parent: %s | Created: %v\n", id, objType, pID, createdAt)
	}
}
