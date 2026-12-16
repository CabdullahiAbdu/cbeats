CREATE TABLE IF NOT EXISTS chunk_references (
    locator TEXT PRIMARY KEY,
    ref_count INT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS file_chunks (
    vault_object_id UUID NOT NULL REFERENCES vault_objects(id) ON DELETE CASCADE,
    locator TEXT NOT NULL REFERENCES chunk_references(locator) ON DELETE RESTRICT,
    sequence_index INT NOT NULL,
    PRIMARY KEY (vault_object_id, sequence_index)
);

CREATE INDEX IF NOT EXISTS idx_file_chunks_locator ON file_chunks(locator);
