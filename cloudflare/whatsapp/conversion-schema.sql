CREATE TABLE IF NOT EXISTS wa_conversion(
 owner_id TEXT PRIMARY KEY,phone TEXT NOT NULL,wa_id TEXT NOT NULL UNIQUE,
 challenge_hash TEXT,expires_ms INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,
 requested_ms INTEGER NOT NULL,verified_ms INTEGER,reminders INTEGER NOT NULL DEFAULT 0,
 paid_ms INTEGER,pix_ms INTEGER,checked_ms INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS wa_conversion_due ON wa_conversion(checked_ms,verified_ms,paid_ms);