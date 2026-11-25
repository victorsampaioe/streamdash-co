CREATE TABLE IF NOT EXISTS migration_mp_pending_observations (
 payment_id TEXT PRIMARY KEY,
 source_version TEXT NOT NULL,
 decision TEXT NOT NULL,
 checked_at_ms INTEGER NOT NULL,
 next_check_at_ms INTEGER NOT NULL
);