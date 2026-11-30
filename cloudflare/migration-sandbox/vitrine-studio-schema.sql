-- Historical metadata stays private and source-authoritative until cutover.
CREATE TABLE IF NOT EXISTS migration_vitrine_history_stage (
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,title TEXT NOT NULL,format TEXT NOT NULL,created_at TEXT NOT NULL,storage_path TEXT,source_snapshot_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS migration_vitrine_history_owner ON migration_vitrine_history_stage(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS migration_vitrine_quota_stage (
 quota_id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,quota_day TEXT NOT NULL,used_count INTEGER NOT NULL CHECK(used_count BETWEEN 0 AND 5),source_snapshot_id TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS migration_vitrine_quota_owner_day ON migration_vitrine_quota_stage(owner_id,quota_day);
CREATE TABLE IF NOT EXISTS migration_vitrine_history_pilot (
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,title TEXT NOT NULL,format TEXT NOT NULL,media_type TEXT NOT NULL,template TEXT NOT NULL,items_json TEXT NOT NULL CHECK(json_valid(items_json)),caption TEXT NOT NULL,
 object_key TEXT NOT NULL UNIQUE,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS migration_vitrine_history_pilot_owner ON migration_vitrine_history_pilot(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS migration_vitrine_quota_pilot (
 owner_id TEXT NOT NULL,quota_day TEXT NOT NULL,used_count INTEGER NOT NULL CHECK(used_count BETWEEN 1 AND 5),PRIMARY KEY(owner_id,quota_day)
);
CREATE TABLE IF NOT EXISTS migration_vitrine_brand_pilot (
 owner_id TEXT PRIMARY KEY,name TEXT NOT NULL,logo_url TEXT NOT NULL,whatsapp TEXT NOT NULL,color TEXT NOT NULL,updated_at_ms INTEGER NOT NULL
);
-- Historical blobs must be verified and copied before their metadata becomes downloadable.
CREATE TABLE IF NOT EXISTS migration_vitrine_history_blobs (
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,object_key TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL
);
