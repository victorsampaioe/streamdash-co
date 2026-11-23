-- TV+ Express: isolated commercial-code inventory, no IPTV streams or content.
-- Keep checkout and automatic issuing disabled until verified authorized reseller,
-- licensed product, matching price/period/package and scoped provider credential.
CREATE TABLE IF NOT EXISTS tvplus_settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tvplus_daily_checkout (
  day_brt TEXT PRIMARY KEY,
  reservations INTEGER NOT NULL DEFAULT 0 CHECK(reservations >= 0 AND reservations <= 10)
);
CREATE TABLE IF NOT EXISTS tvplus_orders (
  order_id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  day_brt TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents >= 100),
  period_index INTEGER NOT NULL CHECK(period_index >= 1),
  package_id INTEGER,
  asaas_environment TEXT NOT NULL CHECK(asaas_environment IN ('sandbox','production')),
  asaas_merchant_fingerprint TEXT NOT NULL,
  asaas_customer_id TEXT,
  asaas_payment_id TEXT UNIQUE,
  external_reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK(status IN ('reserved','creating_customer','creating_payment','awaiting_payment',
      'paid','fulfilling','delivered','needs_review','cancelled','refunded')),
  fulfillment_status TEXT NOT NULL DEFAULT 'not_started'
    CHECK(fulfillment_status IN ('not_started','processing','delivered','review')),
  code_ciphertext TEXT,
  code_nonce TEXT,
  provider_request_id TEXT,
  provider_error_code TEXT,
  asaas_qr_payload TEXT,
  asaas_qr_expires_at TEXT,
  last_payment_check_ms INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  paid_at_ms INTEGER,
  delivered_at_ms INTEGER,
  UNIQUE(owner_user_id,request_id),
  CHECK((code_ciphertext IS NULL AND code_nonce IS NULL)
    OR (code_ciphertext IS NOT NULL AND code_nonce IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS tvplus_orders_owner ON tvplus_orders(owner_user_id,created_at_ms DESC);
CREATE INDEX IF NOT EXISTS tvplus_orders_status ON tvplus_orders(status,updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS tvplus_orders_payment ON tvplus_orders(asaas_payment_id)
 WHERE asaas_payment_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS tvplus_webhook_receipts (
  event_id TEXT PRIMARY KEY,
  order_id TEXT,
  asaas_payment_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  received_at_ms INTEGER NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN(0,1))
);
CREATE INDEX IF NOT EXISTS tvplus_webhook_order ON tvplus_webhook_receipts(order_id,received_at_ms DESC);
-- One product, one code per paid order, 10 new checkouts globally each Brasília day.
INSERT OR IGNORE INTO tvplus_settings VALUES('daily_limit','10',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('checkout_enabled','false',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('auto_fulfillment_enabled','false',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('licensed_resale_verified','false',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('supplier_product_verified','false',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('price_cents','0',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('period_index','0',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('package_id','',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('product_label','TV+ Express',unixepoch('now')*1000);
INSERT OR IGNORE INTO tvplus_settings VALUES('fulfillment_mode','one_code_per_paid_order',unixepoch('now')*1000);
