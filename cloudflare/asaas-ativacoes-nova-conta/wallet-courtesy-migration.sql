-- Apply once as an atomic D1 batch. Preserve every existing ledger entry and trigger.
DROP TRIGGER activation_wallet_ledger_immutable_update;
DROP TRIGGER activation_wallet_ledger_immutable_delete;
DROP TRIGGER activation_wallet_topup_credit_guard;
DROP TRIGGER activation_wallet_credit;
DROP TRIGGER activation_wallet_spend_guard;
DROP TRIGGER activation_wallet_debit;
DROP TRIGGER activation_wallet_reversal;
CREATE TABLE IF NOT EXISTS activation_wallet_ledger_v2 (
 id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN('topup','activation','reversal','activation_refund','courtesy')),
 reference_id TEXT NOT NULL, delta_cents INTEGER NOT NULL CHECK(typeof(delta_cents)='integer' AND delta_cents!=0),
 created_at_ms INTEGER NOT NULL,
 UNIQUE(kind,reference_id),
 CHECK((kind IN('topup','activation_refund','courtesy') AND delta_cents>0) OR (kind IN('activation','reversal') AND delta_cents<0))
);
INSERT INTO activation_wallet_ledger_v2 SELECT * FROM activation_wallet_ledger;
CREATE TABLE activation_wallet_migration_assert (ok INTEGER CHECK(ok=1));
INSERT INTO activation_wallet_migration_assert SELECT CASE WHEN (SELECT count(*) FROM activation_wallet_ledger)=(SELECT count(*) FROM activation_wallet_ledger_v2) AND NOT EXISTS(SELECT * FROM activation_wallet_ledger EXCEPT SELECT * FROM activation_wallet_ledger_v2) THEN 1 ELSE 0 END;
DROP TABLE activation_wallet_migration_assert;
DROP TABLE activation_wallet_ledger;
ALTER TABLE activation_wallet_ledger_v2 RENAME TO activation_wallet_ledger;
CREATE INDEX activation_wallet_ledger_owner ON activation_wallet_ledger(owner_user_id,created_at_ms DESC);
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
CREATE TRIGGER IF NOT EXISTS activation_wallet_reversal AFTER UPDATE OF status ON activation_wallet_topups
WHEN NEW.status='reversed' AND OLD.status='credited'
BEGIN
 INSERT INTO activation_wallet_ledger VALUES('reversal:'||NEW.id,NEW.owner_user_id,'reversal',NEW.id,-NEW.amount_cents,NEW.updated_at_ms);
 INSERT OR IGNORE INTO activation_wallet_holds VALUES(NEW.owner_user_id,'provider_reversal',NEW.updated_at_ms);
END;
CREATE TABLE activation_wallet_courtesy_grants (
 id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer' AND amount_cents BETWEEN 1 AND 50000),
 granted_by TEXT NOT NULL CHECK(length(granted_by) BETWEEN 1 AND 100), reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 250),
 created_at_ms INTEGER NOT NULL
);
CREATE TRIGGER activation_wallet_courtesy_credit AFTER INSERT ON activation_wallet_courtesy_grants
BEGIN
 INSERT INTO activation_wallet_ledger VALUES('courtesy:'||NEW.id,NEW.owner_user_id,'courtesy',NEW.id,NEW.amount_cents,NEW.created_at_ms);
END;
CREATE TRIGGER activation_wallet_courtesy_immutable_update BEFORE UPDATE ON activation_wallet_courtesy_grants
BEGIN SELECT RAISE(ABORT,'wallet_courtesy_immutable'); END;
CREATE TRIGGER activation_wallet_courtesy_immutable_delete BEFORE DELETE ON activation_wallet_courtesy_grants
BEGIN SELECT RAISE(ABORT,'wallet_courtesy_immutable'); END;