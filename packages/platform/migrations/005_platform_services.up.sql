-- 1. Audit-Events (Damit wir wissen, wer wann was gemacht hat):
CREATE TABLE IF NOT EXISTS audit_events (
    id UUID PRIMARY KEY, -- UUIDv7
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    action TEXT NOT NULL,
    ip_hash TEXT,
    success BOOLEAN NOT NULL DEFAULT TRUE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_events_user ON audit_events(user_id);

-- 2. Sync-Snapshots (Für den Offline-Sync-Algorithmus der Clients):
CREATE TABLE IF NOT EXISTS sync_snapshots (
    id UUID PRIMARY KEY, -- UUIDv7
    project_id UUID NOT NULL REFERENCES vault_objects(id) ON DELETE CASCADE,
    
    version INT NOT NULL,
    vector_clock JSONB NOT NULL,
    
    encrypted_manifest TEXT NOT NULL,
    
    parent_snapshot_id UUID REFERENCES sync_snapshots(id) ON DELETE SET NULL,
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, version)
);
CREATE INDEX IF NOT EXISTS idx_sync_snapshots_project ON sync_snapshots(project_id);

-- 3. Notifications (App-Benachrichtigungen):
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY, -- UUIDv7
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    type TEXT NOT NULL,
    encrypted_payload TEXT NOT NULL,
    read BOOLEAN NOT NULL DEFAULT FALSE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id) WHERE read = FALSE;
