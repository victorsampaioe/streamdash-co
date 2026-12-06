-- Private page visibility settings, separate from published snapshots.
CREATE TABLE IF NOT EXISTS migration_page_settings_manifest(id INTEGER PRIMARY KEY CHECK(id=1),source_time_ms INTEGER NOT NULL,owner_count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS migration_page_settings_private(owner_id TEXT PRIMARY KEY,payload_json TEXT NOT NULL CHECK(json_valid(payload_json)));
