package database

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Database wraps the pgxpool to provide application-specific database methods
// and centralize connection management.
type Database struct {
	Pool *pgxpool.Pool
}

// Connect establishes a high-performance connection pool to the PostgreSQL database.
// It uses pgxpool which is optimized for concurrency and high throughput.
func Connect(ctx context.Context, connectionString string) (*Database, error) {
	// Parse the connection string into a configuration object
	config, err := pgxpool.ParseConfig(connectionString)
	if err != nil {
		return nil, fmt.Errorf("failed to parse database configuration: %w", err)
	}

	// Optimize pool settings for a typical web application workload
	config.MaxConns = 50
	config.MinConns = 5
	config.MaxConnLifetime = time.Hour
	config.MaxConnIdleTime = 30 * time.Minute

	// Establish the connection pool
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to the database: %w", err)
	}

	// Verify the connection by sending a quick ping
	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("database ping failed after connection: %w", err)
	}

	log.Println("Successfully established connection pool to the database.")

	return &Database{
		Pool: pool,
	}, nil
}

// Close gracefully shuts down all connections in the pool.
func (db *Database) Close() {
	if db.Pool != nil {
		db.Pool.Close()
		log.Println("Database connection pool closed gracefully.")
	}
}
