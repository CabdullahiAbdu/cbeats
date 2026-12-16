package vault

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/cbeats/platform/internal/middleware"
	"github.com/cbeats/platform/internal/storage"
	"github.com/cbeats/platform/internal/upload"
	"github.com/google/uuid"
)

type Handler struct {
	repo       *Repository
	uploadRepo *upload.Repository
	r2Storage  *storage.R2Storage
}

func NewHandler(repo *Repository, uploadRepo *upload.Repository, r2Storage *storage.R2Storage) *Handler {
	return &Handler{
		repo:       repo,
		uploadRepo: uploadRepo,
		r2Storage:  r2Storage,
	}
}

// HandleGetVaultObjects returns objects for the current user and specified parent ID
func (h *Handler) HandleGetVaultObjects(w http.ResponseWriter, r *http.Request) {
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	
	internalUserID, err := h.uploadRepo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		log.Printf("Failed to find internal user id for %s: %v", supabaseAuthID, err)
		http.Error(w, `{"error":"user not found"}`, http.StatusBadRequest)
		return
	}

	var parentID *uuid.UUID
	parentIDStr := r.URL.Query().Get("parent_id")
	if parentIDStr != "" {
		id, err := uuid.Parse(parentIDStr)
		if err == nil {
			parentID = &id
		}
	}

	objects, err := h.repo.GetObjectsByParent(r.Context(), internalUserID, parentID)
	if err != nil {
		log.Printf("Failed to get vault objects: %v", err)
		http.Error(w, `{"error":"database error"}`, http.StatusInternalServerError)
		return
	}
	
	if objects == nil {
		objects = []VaultObjectList{} // Return empty array instead of null
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"data": objects,
	})
}

// HandleDownload generates a presigned R2 GET URL for a specific file
func (h *Handler) HandleDownload(w http.ResponseWriter, r *http.Request) {
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	
	internalUserID, err := h.uploadRepo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		log.Printf("Failed to find internal user id for %s: %v", supabaseAuthID, err)
		http.Error(w, `{"error":"user not found"}`, http.StatusBadRequest)
		return
	}

	fileIDStr := r.PathValue("id")
	if fileIDStr == "" {
		http.Error(w, `{"error":"missing file id"}`, http.StatusBadRequest)
		return
	}

	fileID, err := uuid.Parse(fileIDStr)
	if err != nil {
		http.Error(w, `{"error":"invalid file id"}`, http.StatusBadRequest)
		return
	}

	// Get storage path from DB to ensure user owns the file
	storagePath, err := h.repo.GetObjectStoragePath(r.Context(), internalUserID, fileID)
	if err != nil {
		log.Printf("Failed to get storage path: %v", err)
		http.Error(w, `{"error":"file not found or unauthorized"}`, http.StatusNotFound)
		return
	}

	// Generate Presigned URL
	downloadURL, err := h.r2Storage.GeneratePresignedGetURL(r.Context(), storagePath)
	if err != nil {
		log.Printf("Failed to generate presigned URL: %v", err)
		http.Error(w, `{"error":"storage error"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"downloadUrl": downloadURL,
	})
}

type StreamBatchRequest struct {
	Locators []string `json:"locators"`
}

type ChunkUrl struct {
	Locator      string `json:"locator"`
	PresignedUrl string `json:"presignedUrl"`
	ExpiresAt    int64  `json:"expiresAt"`
}

func (h *Handler) HandleStreamBatchPresign(w http.ResponseWriter, r *http.Request) {
	supabaseAuthID, ok := r.Context().Value(middleware.UserIDKey).(string)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	internalUserID, err := h.uploadRepo.GetInternalUserID(r.Context(), supabaseAuthID)
	if err != nil {
		http.Error(w, `{"error":"user not found"}`, http.StatusBadRequest)
		return
	}

	var req StreamBatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request"}`, http.StatusBadRequest)
		return
	}

	owns, err := h.repo.UserOwnsLocators(r.Context(), internalUserID, req.Locators)
	if err != nil || !owns {
		http.Error(w, `{"error":"unauthorized access to locators"}`, http.StatusForbidden)
		return
	}

	urls := make([]ChunkUrl, len(req.Locators))
	for i, loc := range req.Locators {
		url, err := h.r2Storage.GeneratePresignedGetURL(r.Context(), loc)
		if err != nil {
			http.Error(w, `{"error":"failed to generate url"}`, http.StatusInternalServerError)
			return
		}
		urls[i] = ChunkUrl{
			Locator:      loc,
			PresignedUrl: url,
			ExpiresAt:    0,
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"chunkUrls": urls,
	})
}
