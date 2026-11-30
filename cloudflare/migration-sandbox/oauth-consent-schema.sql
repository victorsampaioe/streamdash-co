CREATE TABLE IF NOT EXISTS migration_oauth_consent_pilot (handle_hash TEXT PRIMARY KEY,owner_id TEXT NOT NULL,expires_at_ms INTEGER NOT NULL,scope_json TEXT NOT NULL CHECK(json_valid(scope_json)));
