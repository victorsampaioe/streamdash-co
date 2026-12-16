-- Wallet for app licenses only. All money is stored as integer BRL cents.
-- Additive migration; no changes to existing Pix orders or balances.
CREATE TABLE IF NOT EXISTS activation_wallet_config (
 key TEXT PRIMARY KEY, value TEXT NOT NULL
);
INSERT OR IGNORE INTO activation_wallet_config VALUES('enabled','false');
CREATE TABLE IF NOT EXISTS activation_wallet_topups (
 id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, request_id TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents BETWEEN 100 AND 500000),
 merchant_fingerprint TEXT NOT NULL, environment TEXT NOT NULL CHECK(environment IN ('sandbox','production')),
 status TEXT NOT NULL CHECK(status IN('creating','awaiting_payment','credited','needs_review','reversed')),
 qr_id TEXT UNIQUE, payment_id TEXT UNIQUE, pix_payload TEXT, expires_at_ms INTEGER,
 created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL, credited_at_ms INTEGER, last_checked_at_ms INTEGER,
 UNIQUE(owner_user_id,request_id),
 CHECK(status!='credited' OR (qr_id IS NOT NULL AND payment_id IS NOT NULL AND credited_at_ms IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS activation_wallet_topups_owner ON activation_wallet_topups(owner_user_id,created_at_ms DESC);
CREATE TABLE IF NOT EXISTS activation_wallet_holds (
 owner_user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, created_at_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS activation_wallet_spends (
 order_id TEXT PRIMARY KEY REFERENCES pix_orders(order_id),
 owner_user_id TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents>=100),
 created_at_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS activation_wallet_ledger (
 id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN('topup','activation','reversal','activation_refund','courtesy')),
 reference_id TEXT NOT NULL, delta_cents INTEGER NOT NULL CHECK(typeof(delta_cents)='integer' AND delta_cents!=0),
 created_at_ms INTEGER NOT NULL,
 UNIQUE(kind,reference_id),
 CHECK((kind IN('topup','activation_refund','courtesy') AND delta_cents>0) OR (kind IN('activation','reversal') AND delta_cents<0))
);
CREATE INDEX IF NOT EXISTS activation_wallet_ledger_owner ON activation_wallet_ledger(owner_user_id,created_at_ms DESC);
CREATE TABLE IF NOT EXISTS activation_wallet_admin_events (
 topup_id TEXT PRIMARY KEY REFERENCES activation_wallet_topups(id),
 owner_user_id TEXT NOT NULL, amount_cents INTEGER NOT NULL,
 balance_before_cents INTEGER NOT NULL, balance_after_cents INTEGER NOT NULL,
 created_at_ms INTEGER NOT NULL, forwarded_at_ms INTEGER
);
CREATE TRIGGER IF NOT EXISTS activation_wallet_ledger_immutable_update BEFORE UPDATE ON activation_wallet_ledger
BEGIN SELECT RAISE(ABORT,'wallet_ledger_immutable'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_ledger_immutable_delete BEFORE DELETE ON activation_wallet_ledger
BEGIN SELECT RAISE(ABORT,'wallet_ledger_immutable'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_topup_credit_guard BEFORE UPDATE OF status ON activation_wallet_topups
WHEN NEW.status='credited' AND OLD.status!='credited' AND (
 OLD.status!='awaiting_payment' OR NEW.qr_id IS NULL OR NEW.payment_id IS NULL OR NEW.credited_at_ms IS NULL
 OR OLD.qr_id IS NOT NEW.qr_id OR NEW.amount_cents!=OLD.amount_cents OR NEW.owner_user_id!=OLD.owner_user_id
 OR EXISTS(SELECT 1 FROM pix_orders WHERE asaas_payment_id=NEW.payment_id OR static_qr_id=NEW.qr_id)
 OR EXISTS(SELECT 1 FROM activation_wallet_ledger WHERE kind='topup' AND reference_id=NEW.id))
BEGIN SELECT RAISE(ABORT,'wallet_invalid_credit'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_topup_insert_guard BEFORE INSERT ON activation_wallet_topups
WHEN NEW.status!='creating' BEGIN SELECT RAISE(ABORT,'wallet_new_topup_must_be_creating'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_topup_identity_guard BEFORE UPDATE ON activation_wallet_topups
WHEN NEW.id!=OLD.id OR NEW.owner_user_id!=OLD.owner_user_id OR NEW.request_id!=OLD.request_id
 OR NEW.amount_cents!=OLD.amount_cents OR NEW.merchant_fingerprint!=OLD.merchant_fingerprint
 OR NEW.environment!=OLD.environment OR (OLD.qr_id IS NOT NULL AND OLD.qr_id IS NOT NEW.qr_id)
 OR (OLD.payment_id IS NOT NULL AND OLD.payment_id IS NOT NEW.payment_id)
BEGIN SELECT RAISE(ABORT,'wallet_topup_identity_immutable'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_credit AFTER UPDATE OF status ON activation_wallet_topups
WHEN NEW.status='credited' AND OLD.status!='credited'
BEGIN
 INSERT INTO activation_wallet_ledger VALUES('topup:'||NEW.id,NEW.owner_user_id,'topup',NEW.id,NEW.amount_cents,NEW.credited_at_ms);
 INSERT INTO activation_wallet_admin_events(topup_id,owner_user_id,amount_cents,balance_before_cents,balance_after_cents,created_at_ms)
 SELECT NEW.id,NEW.owner_user_id,NEW.amount_cents,coalesce(sum(delta_cents),0)-NEW.amount_cents,coalesce(sum(delta_cents),0),NEW.credited_at_ms FROM activation_wallet_ledger WHERE owner_user_id=NEW.owner_user_id;
END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_spend_guard BEFORE INSERT ON activation_wallet_spends
WHEN EXISTS(SELECT 1 FROM activation_wallet_holds WHERE owner_user_id=NEW.owner_user_id)
 OR NOT EXISTS(SELECT 1 FROM pix_orders p WHERE p.order_id=NEW.order_id AND p.owner_user_id=NEW.owner_user_id AND p.amount_cents=NEW.amount_cents AND p.status='paid_pending_activation' AND p.external_reference='wallet-order-'||p.order_id AND p.asaas_payment_id IS NULL AND p.static_qr_id IS NULL AND p.supplier_state='not_submitted')
 OR coalesce((SELECT sum(delta_cents) FROM activation_wallet_ledger WHERE owner_user_id=NEW.owner_user_id),0)<NEW.amount_cents
BEGIN SELECT RAISE(ABORT,'wallet_insufficient_or_invalid'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_debit AFTER INSERT ON activation_wallet_spends
BEGIN INSERT INTO activation_wallet_ledger VALUES('activation:'||NEW.order_id,NEW.owner_user_id,'activation',NEW.order_id,-NEW.amount_cents,NEW.created_at_ms); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_spends_no_update BEFORE UPDATE ON activation_wallet_spends
BEGIN SELECT RAISE(ABORT,'wallet_spend_immutable'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_spends_no_delete BEFORE DELETE ON activation_wallet_spends
BEGIN SELECT RAISE(ABORT,'wallet_spend_immutable'); END;
-- Reversal may create a negative book balance, which freezes further spending.
CREATE TRIGGER IF NOT EXISTS activation_wallet_reversal AFTER UPDATE OF status ON activation_wallet_topups
WHEN NEW.status='reversed' AND OLD.status='credited'
BEGIN
 INSERT INTO activation_wallet_ledger VALUES('reversal:'||NEW.id,NEW.owner_user_id,'reversal',NEW.id,-NEW.amount_cents,NEW.updated_at_ms);
 INSERT OR IGNORE INTO activation_wallet_holds VALUES(NEW.owner_user_id,'provider_reversal',NEW.updated_at_ms);
END;

-- Reject conflicting Pix/wallet orders atomically; preserve normal Pix behavior
-- when neither order is wallet-funded.
CREATE TRIGGER IF NOT EXISTS activation_wallet_cross_order_guard BEFORE INSERT ON pix_orders
WHEN (NEW.external_reference LIKE 'wallet-order-%' AND NEW.status='paid_pending_activation' AND NEW.asaas_payment_id IS NULL AND NEW.static_qr_id IS NULL
 OR EXISTS(SELECT 1 FROM pix_orders p JOIN activation_wallet_spends w ON w.order_id=p.order_id
 WHERE p.owner_user_id=NEW.owner_user_id AND p.app_id=NEW.app_id AND p.mac_normalized=NEW.mac_normalized
 AND (p.status IN('paid_pending_activation','needs_review') OR (p.status='activated' AND p.created_at_ms>NEW.created_at_ms-1800000))))
 AND EXISTS(SELECT 1 FROM pix_orders p WHERE p.owner_user_id=NEW.owner_user_id AND p.app_id=NEW.app_id AND p.mac_normalized=NEW.mac_normalized
 AND (p.status IN('prepared','creating_customer','creating_payment','awaiting_payment','confirmed','received','paid_pending_activation','needs_review') OR (p.status='activated' AND p.created_at_ms>NEW.created_at_ms-1800000)))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_topup_transition_guard BEFORE UPDATE OF status ON activation_wallet_topups
WHEN NEW.status!=OLD.status AND NOT (
 (OLD.status='creating' AND NEW.status IN('awaiting_payment','needs_review')) OR
 (OLD.status='awaiting_payment' AND NEW.status IN('credited','needs_review')) OR
 (OLD.status='credited' AND NEW.status='reversed'))
BEGIN SELECT RAISE(ABORT,'wallet_invalid_transition'); END;

CREATE TABLE IF NOT EXISTS activation_wallet_courtesy_grants (
 id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents BETWEEN 1 AND 50000),
 granted_by TEXT NOT NULL CHECK(length(granted_by) BETWEEN 1 AND 100), reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 250),
 created_at_ms INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS activation_wallet_courtesy_credit AFTER INSERT ON activation_wallet_courtesy_grants
BEGIN
 INSERT INTO activation_wallet_ledger VALUES('courtesy:'||NEW.id,NEW.owner_user_id,'courtesy',NEW.id,NEW.amount_cents,NEW.created_at_ms);
END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_courtesy_immutable_update BEFORE UPDATE ON activation_wallet_courtesy_grants
BEGIN SELECT RAISE(ABORT,'wallet_courtesy_immutable'); END;
CREATE TRIGGER IF NOT EXISTS activation_wallet_courtesy_immutable_delete BEFORE DELETE ON activation_wallet_courtesy_grants
BEGIN SELECT RAISE(ABORT,'wallet_courtesy_immutable'); END;

-- Only an authenticated supplier's terminal incorrect result can release a
-- previously debited wallet order. The immutable unique ledger reference
-- prevents duplicate credit even when a provider result is repeated.
CREATE TRIGGER IF NOT EXISTS activation_wallet_refund_incorrect
AFTER UPDATE OF status,supplier_state,last_error_code ON pix_orders
WHEN OLD.status='paid_pending_activation'
 AND OLD.supplier_state='accepted'
 AND NEW.status='needs_review'
 AND NEW.supplier_state='needs_review'
 AND NEW.last_error_code='provider_incorrect'
 AND NEW.external_reference='wallet-order-'||NEW.order_id
 AND NEW.asaas_payment_id IS NULL AND NEW.static_qr_id IS NULL
 AND NEW.paid_at_ms IS NOT NULL
 AND OLD.order_id=NEW.order_id AND OLD.owner_user_id=NEW.owner_user_id
 AND OLD.amount_cents=NEW.amount_cents
 AND EXISTS(SELECT 1 FROM activation_wallet_spends w
 JOIN activation_wallet_ledger d ON d.kind='activation' AND d.reference_id=w.order_id
 AND d.owner_user_id=w.owner_user_id AND d.delta_cents=-w.amount_cents
 WHERE w.order_id=NEW.order_id AND w.owner_user_id=NEW.owner_user_id
 AND w.amount_cents=NEW.amount_cents)
BEGIN
 INSERT INTO activation_wallet_ledger(id,owner_user_id,kind,reference_id,delta_cents,created_at_ms)
 SELECT 'activation_refund:'||NEW.order_id,NEW.owner_user_id,'activation_refund',NEW.order_id,NEW.amount_cents,NEW.updated_at_ms
 WHERE NOT EXISTS(SELECT 1 FROM activation_wallet_ledger WHERE kind='activation_refund' AND reference_id=NEW.order_id);
 UPDATE pix_orders SET status='refunded',last_error_code='provider_incorrect_wallet_refunded'
 WHERE order_id=NEW.order_id AND status='needs_review'
 AND EXISTS(SELECT 1 FROM activation_wallet_ledger r WHERE r.kind='activation_refund'
 AND r.reference_id=NEW.order_id AND r.owner_user_id=NEW.owner_user_id AND r.delta_cents=NEW.amount_cents);
END;
