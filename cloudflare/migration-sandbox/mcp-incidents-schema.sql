CREATE TABLE IF NOT EXISTS migration_mcp_incidents_stage (id TEXT PRIMARY KEY,server_id TEXT NOT NULL,started_at TEXT NOT NULL,ended_at TEXT,incident_type TEXT,source_snapshot_id TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS migration_mcp_incidents_server_time ON migration_mcp_incidents_stage(server_id,started_at);
