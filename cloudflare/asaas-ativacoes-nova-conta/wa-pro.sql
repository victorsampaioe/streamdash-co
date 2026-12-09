-- WhatsApp IA PRO orders (NEW_ASAAS_DB). Paid orders are read by the WhatsApp PRO worker.
CREATE TABLE IF NOT EXISTS wa_pro_orders(
 order_id TEXT PRIMARY KEY,
 owner_user_id TEXT NOT NULL,
 request_id TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(amount_cents>=100),
 promo INTEGER NOT NULL DEFAULT 0,
 merchant_fingerprint TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN('creating','awaiting_payment','paid','expired','needs_review')),
 static_qr_id TEXT, pix_payload TEXT, pix_image TEXT, expires_at TEXT,
 asaas_payment_id TEXT UNIQUE, paid_at_ms INTEGER, last_check_at_ms INTEGER,
 created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
 UNIQUE(owner_user_id,request_id)
);
CREATE INDEX IF NOT EXISTS wa_pro_orders_status ON wa_pro_orders(status,updated_at_ms);
CREATE TABLE IF NOT EXISTS wa_pro_config(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at_ms INTEGER NOT NULL);
