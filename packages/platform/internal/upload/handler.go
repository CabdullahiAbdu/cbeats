package upload

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"

	"github.com/cbeats/platform/internal/middleware"
	"github.com/cbeats/platform/internal/storage"
	"github.com/google/uuid"
)

// Handler provides HTTP endpoints for uploading files.
type Handler struct {
	repo      *Repository
	r2Storage *storage.R2Storage
}

// NewHandler creates a new upload handler.
func NewHandler(repo *Repository, r2Storage *storage.R2Storage) *Handler {
	return &Handler{
		repo:      repo,
		r2Storage: r2Storage,
	}
}

// PresignRequest represents the payload from the frontend to request an upload URL.
type PresignRequest struct {
	EncryptedDisplayName string     `json:"encryptedDisplayName"`
	ParentID             *uuid.UUID `json:"parentId,omitempty"`
	AIBpm                *float64   `json:"aiBpm,omitempty"`
	AIKey                *string    `json:"aiKey,omitempty"`
	TreeMac              *string    `json:"treeMac,omitempty"`
	ContentType          string     `json:"contentType"`
}

// HandlePresign generates a Presigned URL and creates a pending vault object in the database.
func (h *Handler) HandlePresign(w http.ResponseWriter, r *http.Request) {
	// 1. Get authenticated user from context (set by authMiddleware)
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	
	// Lookup the internal database users.id using the supabase_auth_id
	internalUserID, err := h.repo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		log.Printf("Failed to find internal user id for %s: %v", supabaseAuthID, err)
		http.Error(w, `{"error":"user not found in internal database"}`, http.StatusBadRequest)
		return
	}

	// 2. Parse request payload
	var req PresignRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid payload"}`, http.StatusBadRequest)
		return
	}

	// 3. Generate UUID and Storage Key
	// Big Tech Pattern: The storage key maps to a virtual "folder" per user in the R2 bucket.
	// Example: "user_999/uuid-v7.enc"
	fileID, err := uuid.NewV7()
	if err != nil {
		http.Error(w, `{"error":"failed to generate uuid"}`, http.StatusInternalServerError)
		return
	}
	
	storageKey := fmt.Sprintf("user_%s/%s.enc", internalUserID.String(), fileID.String())

	// 4. Get Presigned URL from Cloudflare R2
	presignedURL, err := h.r2Storage.GeneratePresignedPutURL(r.Context(), storageKey, req.ContentType)
	if err != nil {
		log.Printf("Failed to generate presigned URL: %v", err)
		http.Error(w, `{"error":"storage error"}`, http.StatusInternalServerError)
		return
	}

	// 5. Create "Pending" Vault Object in Database
	obj := VaultObject{
		ID:                   fileID,
		OwnerID:              internalUserID,
		EncryptedDisplayName: req.EncryptedDisplayName,
		StoragePath:          storageKey,
		ObjectType:           "file",
		ParentID:             req.ParentID,
		AIBpm:                req.AIBpm,
		AIKey:                req.AIKey,
		TreeMac:              req.TreeMac,
	}
	
	if err := h.repo.CreateVaultObject(r.Context(), obj); err != nil {
		log.Printf("Failed to create vault object: %v", err)
		http.Error(w, `{"error":"database error"}`, http.StatusInternalServerError)
		return
	}

	// 6. Return Presigned URL and File ID to frontend
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"uploadUrl": presignedURL,
		"fileId":    fileID.String(),
	})
}

// FinalizeRequest represents the payload from the frontend to mark an upload as complete.
type FinalizeRequest struct {
	FileID            uuid.UUID `json:"fileId"`
	OriginalSize      int64     `json:"originalSize"`
	EncryptedSize     int64     `json:"encryptedSize"`
	EncryptedDEK      string    `json:"encryptedDek"`
	EncryptedManifest string    `json:"encryptedManifest"`
	Locators          []string  `json:"locators"`
}

// HandleFinalize marks a pending vault object as fully uploaded and saves the metadata.
func (h *Handler) HandleFinalize(w http.ResponseWriter, r *http.Request) {
	// 1. Get authenticated user
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	
	internalUserID, err := h.repo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		log.Printf("Failed to find internal user id for %s: %v", supabaseAuthID, err)
		http.Error(w, `{"error":"user not found in internal database"}`, http.StatusBadRequest)
		return
	}

	// 2. Parse request
	var req FinalizeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid payload"}`, http.StatusBadRequest)
		return
	}

	// 3. Update the vault object in the database
	err = h.repo.FinalizeVaultObject(
		r.Context(),
		req.FileID,
		internalUserID,
		req.OriginalSize,
		req.EncryptedSize,
		req.EncryptedDEK,
		req.EncryptedManifest,
		req.Locators,
	)
	
	if err != nil {
		log.Printf("Failed to finalize vault object: %v", err)
		http.Error(w, `{"error":"database error"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}

// CreateFolderRequest represents the payload to create a new folder
type CreateFolderRequest struct {
	ID                   uuid.UUID  `json:"id"`
	EncryptedDisplayName string     `json:"encryptedDisplayName"`
	EncryptedManifest    *string    `json:"encryptedManifest,omitempty"`
	ParentID             *uuid.UUID `json:"parentId,omitempty"`
	TreeMac              *string    `json:"treeMac,omitempty"`
}

// HandleCreateFolder creates a new folder in the vault.
func (h *Handler) HandleCreateFolder(w http.ResponseWriter, r *http.Request) {
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	
	internalUserID, err := h.repo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		log.Printf("Failed to find internal user id for %s: %v", supabaseAuthID, err)
		http.Error(w, `{"error":"user not found in internal database"}`, http.StatusBadRequest)
		return
	}

	var req CreateFolderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid payload"}`, http.StatusBadRequest)
		return
	}

	obj := VaultObject{
		ID:                   req.ID, // The ID must be generated client-side to calculate the MAC before upload
		OwnerID:              internalUserID,
		EncryptedDisplayName: req.EncryptedDisplayName,
		EncryptedManifest:    req.EncryptedManifest,
		ObjectType:           "folder",
		ParentID:             req.ParentID,
		TreeMac:              req.TreeMac,
	}
	
	if err := h.repo.CreateVaultObject(r.Context(), obj); err != nil {
		log.Printf("Failed to create folder object: %v", err)
		http.Error(w, `{"error":"database error"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"folderId": req.ID.String(),
	})
}

// BatchPresignRequest represents the payload from the frontend to request upload URLs for missing chunks.
type BatchPresignRequest struct {
	Locators []string `json:"locators"`
}

// HandleBatchPresign generates a list of Presigned PUT URLs for FastCDC chunks.
func (h *Handler) HandleBatchPresign(w http.ResponseWriter, r *http.Request) {
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	
	_, err := h.repo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		http.Error(w, `{"error":"user not found"}`, http.StatusBadRequest)
		return
	}

	var req BatchPresignRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid payload"}`, http.StatusBadRequest)
		return
	}

	type ChunkUploadUrl struct {
		Locator    string `json:"locator"`
		UploadUrl  string `json:"uploadUrl"`
	}

	pendingLocators := make([]ChunkUploadUrl, 0, len(req.Locators))

	// In a real implementation, we would check the chunk_references table here to see which locators ALREADY exist.
	// If a locator exists, we omit it from pendingLocators (Zero-Upload deduplication!).
	// For now, since chunk_references is empty, we just issue URLs for all requested.
	missingLocators, err := h.repo.FindMissingLocators(r.Context(), req.Locators)
	if err != nil {
		http.Error(w, `{"error":"database error"}`, http.StatusInternalServerError)
		return
	}

	for _, loc := range missingLocators {
		url, err := h.r2Storage.GeneratePresignedPutURL(r.Context(), loc, "application/octet-stream")
		if err != nil {
			http.Error(w, `{"error":"storage error"}`, http.StatusInternalServerError)
			return
		}
		pendingLocators = append(pendingLocators, ChunkUploadUrl{
			Locator:   loc,
			UploadUrl: url,
		})
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"pendingLocators": pendingLocators,
	})
}
