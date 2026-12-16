package main

import (
	"database/sql"
	"fmt"
	"log"
	"os"

	_ "github.com/lib/pq"
)

func main() {
	connStr := os.Getenv("DATABASE_URL")
	if connStr == "" {
		log.Fatal("DATABASE_URL environment variable is required")
	}
	if len(os.Args) < 2 || os.Args[1] != "--confirm" {
		log.Fatal("Refusing destructive reset without --confirm flag")
	}

	db, err := sql.Open("postgres", connStr)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	_, err = db.Exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO public;")
	if err != nil {
		log.Fatal(err)
	}

	// Also drop schema migrations table if it exists
	_, _ = db.Exec("DROP TABLE IF EXISTS schema_migrations;")

	fmt.Println("Database completely reset!")
}
