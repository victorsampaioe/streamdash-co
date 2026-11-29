CREATE TABLE IF NOT EXISTS migration_vitrine_brands_stage (
 owner_id TEXT PRIMARY KEY,name TEXT NOT NULL,logo_url TEXT NOT NULL,whatsapp TEXT NOT NULL,color TEXT NOT NULL,source_snapshot_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS migration_vitrine_brand_logo_pilot (
 owner_id TEXT PRIMARY KEY,object_key TEXT NOT NULL,content_type TEXT NOT NULL,bytes INTEGER NOT NULL,updated_at_ms INTEGER NOT NULL
);
