-- Isolated audit lab, independent of the old database.
CREATE TABLE IF NOT EXISTS migration_audit_lab_checks(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,label TEXT NOT NULL,target_url TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('partial','failed','unavailable')),http_status INTEGER,duration_ms INTEGER NOT NULL,diagnostic TEXT NOT NULL,checked_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS migration_audit_lab_owner_idx ON migration_audit_lab_checks(owner_id,checked_at DESC);
CREATE TABLE IF NOT EXISTS migration_audit_lab_limits(owner_id TEXT PRIMARY KEY,last_run_ms INTEGER NOT NULL);
