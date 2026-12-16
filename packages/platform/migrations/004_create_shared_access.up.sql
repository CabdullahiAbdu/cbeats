-- 1. Der logische Schuhkarton (Die Gruppe)
CREATE TABLE IF NOT EXISTS trusted_circles (
    id UUID PRIMARY KEY, -- UUIDv7
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    encrypted_name TEXT NOT NULL,
    encrypted_description TEXT,
    
    -- Die aktuelle Epoche (Version) des Circle Keys
    current_key_version INT NOT NULL DEFAULT 1, 
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trusted_circles_owner ON trusted_circles(owner_id);

-- 2. Die Schlüssel-Historie (Für die Zeitreise alter Dateien)
CREATE TABLE IF NOT EXISTS circle_key_epochs (
    id UUID PRIMARY KEY, -- UUIDv7
    circle_id UUID NOT NULL REFERENCES trusted_circles(id) ON DELETE CASCADE,
    version INT NOT NULL,
    
    -- Der alte Circle-Key verschlüsselt mit dem neuen Circle-Key! (Bleibt bei der neusten Version NULL)
    encrypted_previous_key TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (circle_id, version)
);

-- 3. Die Mitglieder (Wer ist aktuell in der Box?)
CREATE TABLE IF NOT EXISTS circle_members (
    id UUID PRIMARY KEY, -- UUIDv7
    circle_id UUID NOT NULL REFERENCES trusted_circles(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    role VARCHAR(50) NOT NULL DEFAULT 'member',
    
    -- Der Circle Master Key (der aktuellen Epoche) verschlüsselt mit dem Public Key DIESES Users
    encrypted_circle_key TEXT NOT NULL,
    
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (circle_id, user_id),
    CHECK (role IN ('owner', 'admin', 'member'))
);

CREATE INDEX IF NOT EXISTS idx_circle_members_user ON circle_members(user_id);

-- 4. Die Dateifreigaben (Der "Nachschlüssel" zum Datei-Haus wird an den Circle übergeben)
CREATE TABLE IF NOT EXISTS shared_access (
    id UUID PRIMARY KEY, -- UUIDv7
    file_id UUID NOT NULL REFERENCES vault_objects(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    receiver_id UUID REFERENCES users(id) ON DELETE CASCADE,
    circle_id UUID REFERENCES trusted_circles(id) ON DELETE CASCADE,
    
    -- DAS IST DER DURCHBRUCH: Hier liegt der File Master Key! 
    -- Verschlüsselt entweder mit dem Public Key des Receivers ODER mit dem Circle Master Key.
    encrypted_file_master_key TEXT NOT NULL, 
    
    -- Wichtig fürs Ratcheting: Mit welcher Epoche des Circle Keys wurde dieser File Master Key verpackt?
    circle_key_version INT,
    
    encrypted_display_name TEXT NOT NULL,
    permission_level VARCHAR(50) NOT NULL DEFAULT 'view',
    
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    
    -- Entweder Single-User ODER Circle, nie beides
    CHECK (
        (receiver_id IS NOT NULL AND circle_id IS NULL) OR 
        (receiver_id IS NULL AND circle_id IS NOT NULL)
    ),
    CHECK (permission_level IN ('view', 'edit')),
    -- Verhindert Phantom-Epochen:
    FOREIGN KEY (circle_id, circle_key_version) REFERENCES circle_key_epochs(circle_id, version) ON DELETE RESTRICT
);

-- Indizes für schnelle Abfragen (ausschließlich aktive Freigaben)
CREATE INDEX IF NOT EXISTS idx_shared_access_receiver 
ON shared_access(receiver_id, revoked_at);

CREATE INDEX IF NOT EXISTS idx_shared_access_circle 
ON shared_access(circle_id, revoked_at);

CREATE INDEX IF NOT EXISTS idx_shared_access_file 
ON shared_access(file_id);

-- Verhindert doppelte aktive Freigaben für den gleichen User/Circle
CREATE UNIQUE INDEX idx_shared_access_unique_user ON shared_access(file_id, receiver_id) WHERE revoked_at IS NULL AND receiver_id IS NOT NULL;
CREATE UNIQUE INDEX idx_shared_access_unique_circle ON shared_access(file_id, circle_id) WHERE revoked_at IS NULL AND circle_id IS NOT NULL;