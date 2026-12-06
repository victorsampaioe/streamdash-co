-- Isolated staging tables. No credentials and no production writes.
CREATE TABLE IF NOT EXISTS migration_achievement_manifest(id INTEGER PRIMARY KEY CHECK(id=1),source_time_ms INTEGER NOT NULL,catalog_count INTEGER NOT NULL,unlocked_count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS migration_achievement_catalog(code TEXT PRIMARY KEY,emoji TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migration_achievement_unlocked(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,achievement_code TEXT NOT NULL,unlocked_at TEXT NOT NULL,server_id TEXT);
CREATE INDEX IF NOT EXISTS migration_achievement_user_idx ON migration_achievement_unlocked(user_id,unlocked_at);
