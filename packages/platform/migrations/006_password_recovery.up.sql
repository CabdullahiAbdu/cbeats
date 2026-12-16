ALTER TABLE users ADD COLUMN recovery_unlocks_at TIMESTAMPTZ, ADD COLUMN recovery_cancel_token TEXT, ADD COLUMN recovery_link_sent BOOLEAN DEFAULT false;

CREATE INDEX idx_users_recovery_cancel_token ON users(recovery_cancel_token) WHERE recovery_cancel_token IS NOT NULL;