CREATE TABLE IF NOT EXISTS native_activation_shadow_runs (
 id TEXT PRIMARY KEY, checked_at TEXT NOT NULL, orders_count INTEGER NOT NULL,
 matched_count INTEGER NOT NULL, existing_receipts INTEGER NOT NULL, new_candidates INTEGER NOT NULL,
 shared_chat_excluded INTEGER NOT NULL, registry_age_seconds INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS native_activation_shadow_candidates (
 event_key TEXT PRIMARY KEY, order_id TEXT NOT NULL, owner_id TEXT NOT NULL,
 channel_id TEXT NOT NULL, order_status TEXT NOT NULL, supplier_state TEXT NOT NULL,
 observed_at TEXT NOT NULL, already_terminal INTEGER NOT NULL CHECK(already_terminal IN(0,1))
);
