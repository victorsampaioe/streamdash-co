-- Read-only historical metadata; new audits are isolated from production.
CREATE TABLE IF NOT EXISTS migration_visual_audit_stage (
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,label TEXT NOT NULL,target_url TEXT NOT NULL,status TEXT NOT NULL,
 http_status INTEGER,duration_ms INTEGER,checked_at TEXT,diagnostic TEXT,probe_mode TEXT NOT NULL,
 has_capture INTEGER NOT NULL CHECK(has_capture IN(0,1)),source_snapshot_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS migration_visual_audit_owner ON migration_visual_audit_stage(owner_id,checked_at DESC);
CREATE TABLE IF NOT EXISTS migration_visual_audit_pilot (
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,label TEXT NOT NULL,target_url TEXT NOT NULL,status TEXT NOT NULL,
 http_status INTEGER,duration_ms INTEGER,checked_at TEXT NOT NULL,diagnostic TEXT,probe_mode TEXT NOT NULL,
 screenshot_storage_path TEXT
);
CREATE INDEX IF NOT EXISTS migration_visual_audit_pilot_owner ON migration_visual_audit_pilot(owner_id,checked_at DESC);
CREATE TABLE IF NOT EXISTS migration_visual_audit_locks (owner_id TEXT PRIMARY KEY,until_ms INTEGER NOT NULL);
