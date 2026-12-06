-- Private staging metadata only. No OAuth credentials or tool arguments.
CREATE TABLE IF NOT EXISTS migration_mcp_activity_manifest(id INTEGER PRIMARY KEY CHECK(id=1),source_time_ms INTEGER NOT NULL,record_count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS migration_mcp_activity_stage(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,tool TEXT NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN('ok','error')),created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS migration_mcp_activity_user_idx ON migration_mcp_activity_stage(user_id,created_at DESC);
