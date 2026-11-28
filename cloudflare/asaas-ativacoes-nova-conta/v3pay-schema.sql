-- Additive only. Apply after backing up D1 and verifying the live schema.
-- Existing Asaas order IDs, QR codes and payment events are untouched.
CREATE TABLE IF NOT EXISTS v3pay_orders(
 order_id TEXT PRIMARY KEY REFERENCES pix_orders(order_id),
 provider_order_id TEXT UNIQUE,
 checkout_url TEXT,
 state TEXT NOT NULL DEFAULT 'creating' CHECK(state IN('creating','pending','paid','expired','refunded','canceled','unknown')),
 last_check_at_ms INTEGER,
 created_at_ms INTEGER NOT NULL,
 updated_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS v3pay_orders_reconcile ON v3pay_orders(state,last_check_at_ms);
