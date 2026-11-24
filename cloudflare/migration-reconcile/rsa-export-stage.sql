CREATE TABLE IF NOT EXISTS migration_rsa_export_stage (
 server_id TEXT PRIMARY KEY NOT NULL,
 source_updated_at TEXT NOT NULL,
 recipient_key_id TEXT NOT NULL,
 sealed_json TEXT NOT NULL,
 imported_at TEXT NOT NULL,
 verification_status TEXT NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending','verified','failed')),
 verified_at TEXT
);
CREATE TABLE IF NOT EXISTS migration_rsa_export_runs (
 id TEXT PRIMARY KEY NOT NULL, checked_at TEXT NOT NULL,
 status TEXT NOT NULL, imported_count INTEGER NOT NULL DEFAULT 0,
 pages INTEGER NOT NULL DEFAULT 0, error_code TEXT
);
CREATE TABLE IF NOT EXISTS migration_rsa_export_control (
 id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1))
);
INSERT OR IGNORE INTO migration_rsa_export_control(id,enabled) VALUES(1,1);
