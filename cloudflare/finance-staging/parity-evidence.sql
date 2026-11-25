-- Evidence only. Does not enable cutover or authorize a financial mutation.
CREATE TABLE IF NOT EXISTS migration_finance_parity_evidence (
 check_id TEXT PRIMARY KEY,
 checked_at TEXT NOT NULL,
 payment_rows INTEGER NOT NULL CHECK(payment_rows>=0),
 subscription_rows INTEGER NOT NULL CHECK(subscription_rows>=0),
 wallet_rows INTEGER NOT NULL CHECK(wallet_rows>=0),
 approved_cents INTEGER NOT NULL CHECK(approved_cents>=0),
 wallet_credits INTEGER NOT NULL CHECK(wallet_credits>=0),
 missing_rows INTEGER NOT NULL CHECK(missing_rows>=0),
 extra_rows INTEGER NOT NULL CHECK(extra_rows>=0),
 date_errors INTEGER NOT NULL CHECK(date_errors>=0),
 max_date_delta_ms REAL NOT NULL CHECK(max_date_delta_ms>=0),
 scope TEXT NOT NULL CHECK(scope='read_only_finance_snapshot'),
 production_authoritative INTEGER NOT NULL DEFAULT 0 CHECK(production_authoritative=0)
);