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

-- WhatsApp assistant (Whapi webhook). Separate from notifications.
CREATE TABLE IF NOT EXISTS wa_ai_inbox(msg_id TEXT PRIMARY KEY, wa_id TEXT NOT NULL, created_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS wa_ai_chats(wa_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, name TEXT, owner_id TEXT, mode TEXT NOT NULL DEFAULT 'bot', human_since_ms INTEGER, pending TEXT, pending_exp_ms INTEGER, last_order_id TEXT, last_in_ms INTEGER, last_out_ms INTEGER, in_count INTEGER NOT NULL DEFAULT 0, out_count INTEGER NOT NULL DEFAULT 0, warned_ms INTEGER, created_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS wa_ai_messages(id TEXT PRIMARY KEY, wa_id TEXT NOT NULL, dir TEXT NOT NULL, text TEXT NOT NULL, intent TEXT, created_ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS wa_ai_messages_chat ON wa_ai_messages(wa_id, created_ms);
CREATE TABLE IF NOT EXISTS wa_ai_tickets(id TEXT PRIMARY KEY, wa_id TEXT NOT NULL, owner_id TEXT, subject TEXT, summary TEXT, status TEXT NOT NULL DEFAULT 'open', created_ms INTEGER NOT NULL, closed_ms INTEGER);
CREATE TABLE IF NOT EXISTS wa_ai_events(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, detail TEXT, created_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS wa_ai_usage(day TEXT PRIMARY KEY, ai_calls INTEGER NOT NULL DEFAULT 0, ai_tokens INTEGER NOT NULL DEFAULT 0, msgs_in INTEGER NOT NULL DEFAULT 0, msgs_out INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS wa_ai_orders(id TEXT PRIMARY KEY, wa_id TEXT NOT NULL, owner_id TEXT NOT NULL, kind TEXT NOT NULL, method TEXT, ref_id TEXT, app_name TEXT, amount_cents INTEGER, status TEXT, created_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL);
-- Automatic banners only after the customer agrees in the panel (NULL = not asked yet).
ALTER TABLE wa_settings ADD COLUMN art_consent INTEGER;
ALTER TABLE wa_settings ADD COLUMN art_consent_ms INTEGER;
