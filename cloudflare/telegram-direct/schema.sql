-- Independent Telegram pilot. Never reuse the existing bridge's delivery flag.
CREATE TABLE IF NOT EXISTS direct_telegram_targets (chat_id TEXT PRIMARY KEY NOT NULL, enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)));
CREATE TABLE IF NOT EXISTS direct_telegram_outbox (id TEXT PRIMARY KEY NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, chat_id TEXT NOT NULL, body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4096), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','delivered','failed','uncertain')), attempts INTEGER NOT NULL DEFAULT 0, next_attempt_ms INTEGER NOT NULL, claimed_at_ms INTEGER, completed_at_ms INTEGER, last_error_code TEXT, provider_message_id TEXT, created_at_ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS direct_telegram_pending ON direct_telegram_outbox(status,next_attempt_ms);
INSERT OR IGNORE INTO service_meta(key,value) VALUES('direct_dispatch_enabled','false');
