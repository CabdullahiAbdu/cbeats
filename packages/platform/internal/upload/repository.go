package upload

import (
	"context"

	"github.com/cbeats/platform/internal/database"
	"github.com/google/uuid"
)

// Repository handles database operations for uploads and vault objects.
type Repository struct {
	db *database.Database
}

// NewRepository creates a new upload repository.
func NewRepository(db *database.Database) *Repository {
	return &Repository{db: db}
}

// GetInternalUserID retrieves the internal UUID of a user by their Supabase Auth ID.
func (r *Repository) GetInternalUserID(ctx context.Context, supabaseAuthID string) (uuid.UUID, error) {
	var id uuid.UUID
	err := r.db.Pool.QueryRow(ctx, "SELECT id FROM users WHERE supabase_auth_id = $1", supabaseAuthID).Scan(&id)
	return id, err
}

// VaultObject represents the metadata of a file or folder in the user's vault.
type VaultObject struct {
	ID                 uuid.UUID
	OwnerID            uuid.UUID
	EncryptedDisplayName string
	EncryptedManifest  *string
	StoragePath        string
	ObjectType         string
	ParentID           *uuid.UUID
	AIBpm              *float64
	AIKey              *string
	TreeMac            *string
}

// CreateVaultObject inserts a new pending vault object into the database.
func (r *Repository) CreateVaultObject(ctx context.Context, obj VaultObject) error {
	query := `
		INSERT INTO vault_objects (
			id, owner_id, encrypted_display_name, encrypted_manifest, storage_path, 
			object_type, parent_id, ai_bpm, ai_key, tree_mac
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, $10
		)
	`
	_, err := r.db.Pool.Exec(ctx, query,
		obj.ID,
		obj.OwnerID,
		obj.EncryptedDisplayName,
		obj.EncryptedManifest,
		obj.StoragePath,
		obj.ObjectType,
		obj.ParentID,
		obj.AIBpm,
		obj.AIKey,
		obj.TreeMac,
	)
	return err
}

// FinalizeVaultObject marks an upload as finalized by setting sizes and updating chunk mappings.
func (r *Repository) FinalizeVaultObject(ctx context.Context, id uuid.UUID, ownerID uuid.UUID, originalSize, encryptedSize int64, encryptedDEK, encryptedManifest string, locators []string) error {
	tx, err := r.db.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// 1. Update vault_object
	query := `
		UPDATE vault_objects
		SET original_size = $1,
			encrypted_size = $2,
			encrypted_dek = $3,
			encrypted_manifest = $4,
			updated_at = NOW()
		WHERE id = $5 AND owner_id = $6
	`
	_, err = tx.Exec(ctx, query,
		originalSize,
		encryptedSize,
		encryptedDEK,
		encryptedManifest,
		id,
		ownerID,
	)
	if err != nil {
		return err
	}

	// 2. Insert into chunk_references and file_chunks
	for i, locator := range locators {
		_, err = tx.Exec(ctx, `
			INSERT INTO chunk_references (locator, ref_count)
			VALUES ($1, 1)
			ON CONFLICT (locator) DO UPDATE SET ref_count = chunk_references.ref_count + 1
		`, locator)
		if err != nil {
			return err
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO file_chunks (vault_object_id, locator, sequence_index)
			VALUES ($1, $2, $3)
		`, id, locator, i)
		if err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

// FindMissingLocators returns locators that do not yet exist in the database (Zero-Upload Deduplication).
func (r *Repository) FindMissingLocators(ctx context.Context, locators []string) ([]string, error) {
	if len(locators) == 0 {
		return []string{}, nil
	}

	query := `
		SELECT req_loc
		FROM unnest($1::text[]) AS req_loc
		WHERE NOT EXISTS (
			SELECT 1 FROM chunk_references cr WHERE cr.locator = req_loc
		)
	`
	
	rows, err := r.db.Pool.Query(ctx, query, locators)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var missing []string
	for rows.Next() {
		var loc string
		if err := rows.Scan(&loc); err != nil {
			return nil, err
		}
		missing = append(missing, loc)
	}
	return missing, nil
}
