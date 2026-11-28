-- Separate annual DNS license orders; never modifies subscription or app activation records.
CREATE TABLE IF NOT EXISTS annual_dns_orders(
 order_id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, request_id TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(amount_cents=15000),
 monthly_per_active_cents INTEGER NOT NULL CHECK(monthly_per_active_cents=200),
 merchant_fingerprint TEXT NOT NULL, static_qr_id TEXT UNIQUE, asaas_payment_id TEXT UNIQUE,
 pix_payload TEXT, pix_image TEXT, expires_at TEXT,
 status TEXT NOT NULL CHECK(status IN('creating','awaiting_payment','paid','needs_review','cancelled','refunded')),
 created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL, paid_at_ms INTEGER, last_check_at_ms INTEGER,
 UNIQUE(owner_user_id,request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS annual_dns_one_open ON annual_dns_orders(owner_user_id) WHERE status IN('creating','awaiting_payment','needs_review');
CREATE INDEX IF NOT EXISTS annual_dns_pending ON annual_dns_orders(status,last_check_at_ms);
