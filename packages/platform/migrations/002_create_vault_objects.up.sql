CREATE TABLE IF NOT EXISTS vault_objects (
    id UUID PRIMARY KEY, -- UUIDv7
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    encrypted_display_name TEXT NOT NULL,
    storage_path TEXT,
    object_type VARCHAR(50) NOT NULL,
    
    original_size BIGINT,
    encrypted_size BIGINT,
    
    encrypted_dek TEXT,
    encrypted_manifest TEXT,
    content_hash TEXT,
    
    parent_id UUID REFERENCES vault_objects(id) ON DELETE CASCADE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    
    CHECK (object_type IN ('folder', 'file'))
);

-- Index for initial sync and quick retrieval of vault objects by owner and soft-delete status
CREATE INDEX IF NOT EXISTS idx_vault_owner_sync 
ON vault_objects(owner_id, deleted_at, updated_at DESC);

-- Index for navigation and hierarchical queries, especially for parent-child relationships
CREATE INDEX IF NOT EXISTS idx_vault_navigation 
ON vault_objects(owner_id, parent_id, deleted_at);

-- Index for quick retrieval of vault objects by parent_id
CREATE INDEX IF NOT EXISTS idx_vault_parent_only 
ON vault_objects(parent_id);

CREATE TRIGGER set_timestamp_vault_objects
BEFORE UPDATE ON vault_objects
FOR EACH ROW
EXECUTE FUNCTION trigger_set_timestamp();