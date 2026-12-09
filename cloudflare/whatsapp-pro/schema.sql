-- WhatsApp IA PRO (white label) — D1 streammonitor-whatsapp-pro
CREATE TABLE IF NOT EXISTS pro_config(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pro_tenants(
 owner_id TEXT PRIMARY KEY,
 status TEXT NOT NULL CHECK(status IN('provisioning','waiting_balance','active','suspended','canceled')),
 channel_id TEXT UNIQUE, token_enc TEXT, webhook_secret TEXT NOT NULL,
 phone TEXT, conn TEXT, conn_checked_ms INTEGER, notified_disconnect_ms INTEGER,
 paid_until_ms INTEGER, active_till_ms INTEGER,
 ai_enabled INTEGER NOT NULL DEFAULT 1, profile TEXT NOT NULL DEFAULT '{}',
 created_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL
);
-- One row per PAID order: the idempotency guard for every partner call that costs days.
CREATE TABLE IF NOT EXISTS pro_provisions(
 order_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, kind TEXT NOT NULL, amount_cents INTEGER NOT NULL, paid_at_ms INTEGER,
 status TEXT NOT NULL CHECK(status IN('awaiting_release','pending','creating','extending','waiting_balance','waiting_config','done','error')),
 attempts INTEGER NOT NULL DEFAULT 0, next_try_ms INTEGER NOT NULL DEFAULT 0, detail TEXT,
 created_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pro_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT, kind TEXT NOT NULL, detail TEXT, created_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pro_chats(
 owner_id TEXT NOT NULL, wa_id TEXT NOT NULL, chat_id TEXT NOT NULL, name TEXT,
 mode TEXT NOT NULL DEFAULT 'bot', human_since_ms INTEGER, tags TEXT NOT NULL DEFAULT '[]', notes TEXT, lead_status TEXT,
 last_in_ms INTEGER, last_out_ms INTEGER, unread INTEGER NOT NULL DEFAULT 0, opted_out INTEGER NOT NULL DEFAULT 0, created_ms INTEGER NOT NULL,
 PRIMARY KEY(owner_id, wa_id)
);
CREATE TABLE IF NOT EXISTS pro_messages(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, wa_id TEXT NOT NULL, dir TEXT NOT NULL, text TEXT NOT NULL, provider_id TEXT, created_ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pro_messages_chat ON pro_messages(owner_id, wa_id, created_ms);
CREATE INDEX IF NOT EXISTS pro_messages_provider ON pro_messages(owner_id, provider_id);
CREATE TABLE IF NOT EXISTS pro_inbox(owner_id TEXT NOT NULL, msg_id TEXT NOT NULL, created_ms INTEGER NOT NULL, PRIMARY KEY(owner_id, msg_id));
CREATE TABLE IF NOT EXISTS pro_usage(owner_id TEXT NOT NULL, day TEXT NOT NULL, ai_calls INTEGER NOT NULL DEFAULT 0, ai_tokens INTEGER NOT NULL DEFAULT 0, msgs_in INTEGER NOT NULL DEFAULT 0, msgs_out INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner_id, day));
INSERT OR IGNORE INTO pro_config(key,value,updated_ms) VALUES('dry_run','true',0);
-- Checkout (Mercado Pago Pix via the site's signed bridge). Orders live here.
CREATE TABLE IF NOT EXISTS pro_orders(
 order_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, request_id TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(amount_cents>=100), promo INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL CHECK(status IN('creating','awaiting_payment','paid','expired','needs_review')),
 mp_payment_id TEXT UNIQUE, pix_payload TEXT, pix_image TEXT, expires_at_ms INTEGER,
 paid_at_ms INTEGER, last_check_ms INTEGER, created_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL,
 UNIQUE(owner_id, request_id)
);
CREATE INDEX IF NOT EXISTS pro_orders_status ON pro_orders(status, updated_ms);
INSERT OR IGNORE INTO pro_config(key,value,updated_ms) VALUES('sales_enabled','false',0);
INSERT OR IGNORE INTO pro_config(key,value,updated_ms) VALUES('price_cents','9990',0);
INSERT OR IGNORE INTO pro_config(key,value,updated_ms) VALUES('promo_cents','8990',0);
INSERT OR IGNORE INTO pro_config(key,value,updated_ms) VALUES('promo_slots','10',0);
INSERT OR IGNORE INTO pro_config(key,value,updated_ms) VALUES('manual_release','true',0);
