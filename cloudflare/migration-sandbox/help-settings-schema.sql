-- Read-only staging snapshot, separate from the published help pages.
CREATE TABLE IF NOT EXISTS migration_help_settings_manifest(id INTEGER PRIMARY KEY CHECK(id=1),source_time_ms INTEGER NOT NULL,owner_count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS migration_help_settings_private(owner_id TEXT PRIMARY KEY,payload_json TEXT NOT NULL CHECK(json_valid(payload_json)));
