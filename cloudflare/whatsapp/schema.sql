-- D1: streammonitor-whatsapp
CREATE TABLE IF NOT EXISTS wa_settings(
  owner_id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN(0,1)),
  alerts INTEGER NOT NULL DEFAULT 1 CHECK(alerts IN(0,1)),
  reminders INTEGER NOT NULL DEFAULT 1 CHECK(reminders IN(0,1)),
  activations INTEGER NOT NULL DEFAULT 1 CHECK(activations IN(0,1)),
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wa_outbox(
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN('queued','sent','merged','skipped','dead')),
  attempts INTEGER NOT NULL DEFAULT 0,
  not_before_ms INTEGER NOT NULL,
  created_ms INTEGER NOT NULL,
  sent_ms INTEGER,
  provider_id TEXT,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS wa_outbox_queue ON wa_outbox(status,not_before_ms);
CREATE INDEX IF NOT EXISTS wa_outbox_sent ON wa_outbox(status,sent_ms);
CREATE INDEX IF NOT EXISTS wa_outbox_phone_sent ON wa_outbox(phone,status,sent_ms);
CREATE TABLE IF NOT EXISTS wa_state(
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wa_contacts(
  phone TEXT PRIMARY KEY,
  wa_id TEXT,
  status TEXT NOT NULL,
  checked_ms INTEGER NOT NULL
);
-- artes do dia
ALTER TABLE wa_settings ADD COLUMN art_football INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wa_settings ADD COLUMN art_basketball INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wa_settings ADD COLUMN art_ufc INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wa_settings ADD COLUMN art_theme TEXT NOT NULL DEFAULT 'purple';
ALTER TABLE wa_outbox ADD COLUMN media_key TEXT;
CREATE TABLE IF NOT EXISTS wa_art_jobs(
  owner_id TEXT NOT NULL,
  sport TEXT NOT NULL CHECK(sport IN('football','basketball','ufc')),
  day TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN('pending','running','done','empty','error')),
  attempts INTEGER NOT NULL DEFAULT 0,
  test INTEGER NOT NULL DEFAULT 0,
  theme TEXT,
  phone TEXT,
  error TEXT,
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  PRIMARY KEY(owner_id,sport,day)
);
