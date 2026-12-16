package vault

import (
	"context"
	"time"

	"github.com/cbeats/platform/internal/database"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Repository struct {
	db *database.Database
}

func NewRepository(db *database.Database) *Repository {
	return &Repository{db: db}
}

// VaultObjectList represents an item returned for the grid.
type VaultObjectList struct {
	ID                   uuid.UUID  `json:"id"`
	EncryptedDisplayName string     `json:"encryptedDisplayName"`
	ObjectType           string     `json:"objectType"`
	ParentID             *uuid.UUID `json:"parentId"`
	OriginalSize         *int64     `json:"originalSize"`
	EncryptedManifest    *string    `json:"encryptedManifest"`
	EncryptedDEK         *string    `json:"encryptedDek"`
	TreeMac              *string    `json:"treeMac"`
	UpdatedAt            time.Time  `json:"updatedAt"`
}

// GetObjectsByParent returns all objects for a given owner and parent directory
func (r *Repository) GetObjectsByParent(ctx context.Context, ownerID uuid.UUID, parentID *uuid.UUID) ([]VaultObjectList, error) {
	query := `
		SELECT 
			id, encrypted_display_name, object_type, parent_id, 
			original_size, encrypted_manifest, encrypted_dek, tree_mac, updated_at
		FROM vault_objects
		WHERE owner_id = $1 
		  AND deleted_at IS NULL
	`
	
	// Add condition for parent_id
	if parentID == nil {
		query += " AND parent_id IS NULL"
	} else {
		query += " AND parent_id = $2"
	}
	
	query += " ORDER BY object_type DESC, updated_at DESC" // Folders first, then newest files

	var rows pgx.Rows
	var err error
	
	if parentID == nil {
		rows, err = r.db.Pool.Query(ctx, query, ownerID)
	} else {
		rows, err = r.db.Pool.Query(ctx, query, ownerID, parentID)
	}
	
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var results []VaultObjectList
	for rows.Next() {
		var obj VaultObjectList
		err := rows.Scan(
			&obj.ID, &obj.EncryptedDisplayName, &obj.ObjectType, &obj.ParentID,
			&obj.OriginalSize, &obj.EncryptedManifest, &obj.EncryptedDEK, &obj.TreeMac, &obj.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		results = append(results, obj)
	}
	
	return results, nil
}

// GetObjectStoragePath returns the storage path for a given object if the user owns it
func (r *Repository) GetObjectStoragePath(ctx context.Context, ownerID uuid.UUID, objectID uuid.UUID) (string, error) {
	var path string
	query := `
		SELECT storage_path 
		FROM vault_objects 
		WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL AND object_type = 'file'
	`
	err := r.db.Pool.QueryRow(ctx, query, objectID, ownerID).Scan(&path)
	return path, err
}

// UserOwnsLocators checks if the user has access to ALL the requested chunk locators
func (r *Repository) UserOwnsLocators(ctx context.Context, ownerID uuid.UUID, locators []string) (bool, error) {
	if len(locators) == 0 {
		return true, nil
	}

	query := `
		SELECT COUNT(DISTINCT req_loc)
		FROM unnest($2::text[]) AS req_loc
		WHERE EXISTS (
			SELECT 1 FROM file_chunks fc
			JOIN vault_objects vo ON fc.vault_object_id = vo.id
			WHERE vo.owner_id = $1 AND fc.locator = req_loc
		)
	`
	
	var count int
	err := r.db.Pool.QueryRow(ctx, query, ownerID, locators).Scan(&count)
	if err != nil {
		return false, err
	}
	
	return count == len(locators), nil
}
