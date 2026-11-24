CREATE TABLE IF NOT EXISTS shadow_payments(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,amount_cents INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','paid','cancelled')),provider_charge_id TEXT,external_reference TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shadow_payment_events(event_id TEXT PRIMARY KEY,payment_id TEXT NOT NULL,amount_cents INTEGER NOT NULL,charge_id TEXT,received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS shadow_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT,payment_id TEXT NOT NULL UNIQUE,amount_cents INTEGER NOT NULL);
