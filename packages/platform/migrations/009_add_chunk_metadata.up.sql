ALTER TABLE vault_objects 
ADD COLUMN chunk_size INTEGER DEFAULT 1048576,
ADD COLUMN encrypted_chunk_size INTEGER DEFAULT 1048604,
ADD COLUMN total_chunks INTEGER,
ADD COLUMN total_plaintext_size BIGINT;
