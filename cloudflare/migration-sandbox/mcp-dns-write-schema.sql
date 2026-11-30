-- Isolated test registry only. Never consumed by production DNS workers.
CREATE TABLE IF NOT EXISTS migration_mcp_dns_pilot (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
 host TEXT NOT NULL, description TEXT, revision INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
 UNIQUE(owner_id,id)
);
CREATE INDEX IF NOT EXISTS migration_mcp_dns_pilot_owner ON migration_mcp_dns_pilot(owner_id,deleted_at);
CREATE TABLE IF NOT EXISTS migration_mcp_dns_actions_pilot (
 owner_id TEXT NOT NULL, request_id TEXT NOT NULL, action TEXT NOT NULL,
 input_hash TEXT NOT NULL, attempt_id TEXT NOT NULL, result_json TEXT NOT NULL CHECK(json_valid(result_json)),
 created_at TEXT NOT NULL, PRIMARY KEY(owner_id,request_id)
);
