CREATE TABLE IF NOT EXISTS file_versions (
    id UUID PRIMARY KEY, -- UUIDv7
    vault_object_id UUID NOT NULL REFERENCES vault_objects(id) ON DELETE CASCADE,
    
    version_number INT NOT NULL,
    storage_path TEXT NOT NULL,
    
    encrypted_dek TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    size BIGINT NOT NULL,
    
    -- ON DELETE SET NULL fixes the GDPR Account Deletion bug
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    UNIQUE (vault_object_id, version_number)
);

-- Index for quick retrieval of file versions by vault_object_id and creation date
CREATE INDEX IF NOT EXISTS idx_file_versions_object 
ON file_versions(vault_object_id, created_at DESC);

-- FK added here to avoid circular dependency during table creation
ALTER TABLE vault_objects 
ADD COLUMN current_version_id UUID REFERENCES file_versions(id) ON DELETE SET NULL;