ALTER TABLE vault_objects
ADD COLUMN ai_bpm NUMERIC(5,2),
ADD COLUMN ai_key VARCHAR(10);

-- Index for searching and filtering by AI tags
CREATE INDEX idx_vault_ai_tags ON vault_objects(ai_bpm, ai_key) WHERE object_type = 'file';
