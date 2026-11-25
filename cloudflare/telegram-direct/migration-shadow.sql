-- Shadow-only destination registry and terminal delivery receipts.
-- Never authorize sending using this snapshot alone; the live producer must
-- revalidate tenant ownership and current preferences before cutover.
CREATE TABLE IF NOT EXISTS direct_telegram_channel_stage (
 channel_id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL,
 chat_id TEXT NOT NULL, source_enabled INTEGER NOT NULL CHECK(source_enabled IN(0,1)),
 imported_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS direct_telegram_legacy_receipts (
 source_id TEXT PRIMARY KEY NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,
 terminal_status TEXT NOT NULL CHECK(terminal_status IN('sent','dead')),
 source_created_at TEXT NOT NULL, delivered_at TEXT, imported_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS direct_telegram_channel_owner ON direct_telegram_channel_stage(owner_id);
CREATE TRIGGER IF NOT EXISTS direct_telegram_prevent_legacy_replay
 BEFORE INSERT ON direct_telegram_outbox
 WHEN EXISTS (SELECT 1 FROM direct_telegram_legacy_receipts WHERE idempotency_key=NEW.idempotency_key)
 BEGIN SELECT RAISE(IGNORE); END;
INSERT OR IGNORE INTO service_meta(key,value) VALUES('production_direct_enabled','false');
