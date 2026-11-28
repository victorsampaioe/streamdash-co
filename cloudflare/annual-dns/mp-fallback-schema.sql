-- Same order, immutable payment rail. No changes to subscriptions.
CREATE TABLE IF NOT EXISTS mp_fallback_orders(
 order_id TEXT PRIMARY KEY, product TEXT NOT NULL CHECK(product IN('annual','activation','tvplus')),
 collector_id TEXT NOT NULL, payment_id TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN('creating','pending','paid','unknown','refunded','cancelled')),
 created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mp_fallback_pending ON mp_fallback_orders(product,state,updated_at_ms);
