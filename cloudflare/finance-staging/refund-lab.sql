-- Isolated synthetic lab. Full refunds only. Immutable compensating ledger, never delete the original payment. Source reverses commission; unverified entitlement clawback is held for review.
CREATE TABLE IF NOT EXISTS finance_entitlement_lab_refunds(event_id TEXT PRIMARY KEY CHECK(event_id LIKE 'fixture-%'),payment_id TEXT NOT NULL UNIQUE REFERENCES finance_entitlement_lab_orders(id),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),processed_at TEXT NOT NULL CHECK(julianday(processed_at) IS NOT NULL));

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_reversals(payment_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_orders(id),user_id TEXT NOT NULL,amount_cents INTEGER NOT NULL CHECK(amount_cents<0),processed_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_commission_reversals(payment_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_commissions(payment_id),amount_cents INTEGER NOT NULL CHECK(amount_cents<0),reversed_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_refund_review(payment_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_orders(id),user_id TEXT NOT NULL,plan TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','resolved')));

CREATE TRIGGER IF NOT EXISTS finance_entitlement_lab_reverse AFTER INSERT ON finance_entitlement_lab_refunds BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM finance_entitlement_lab_orders o JOIN finance_entitlement_lab_ledger l ON l.payment_id=o.id WHERE o.id=NEW.payment_id AND o.status='approved' AND o.amount_cents=NEW.amount_cents AND l.amount_cents=NEW.amount_cents) THEN RAISE(ABORT,'invalid_refund') END;
 INSERT INTO finance_entitlement_lab_reversals(payment_id,user_id,amount_cents,processed_at) SELECT id,user_id,-amount_cents,NEW.processed_at FROM finance_entitlement_lab_orders WHERE id=NEW.payment_id;
 INSERT INTO finance_entitlement_lab_commission_reversals(payment_id,amount_cents,reversed_at) SELECT payment_id,-amount_cents,NEW.processed_at FROM finance_entitlement_lab_commissions WHERE payment_id=NEW.payment_id;
 INSERT INTO finance_entitlement_lab_refund_review(payment_id,user_id,plan,reason,status) SELECT id,user_id,plan,'entitlement_reconciliation_required','pending' FROM finance_entitlement_lab_orders WHERE id=NEW.payment_id;
 END;

-- Parameterized statement (provider confirmation required before application):
-- INSERT OR IGNORE INTO finance_entitlement_lab_refunds(event_id,payment_id,amount_cents,processed_at) SELECT ?,o.id,o.amount_cents,? FROM finance_entitlement_lab_orders o JOIN finance_entitlement_lab_ledger l ON l.payment_id=o.id WHERE o.id=? AND o.status='approved' AND o.amount_cents=? AND l.amount_cents=o.amount_cents AND o.provider=? AND o.charge_id=? AND o.external_reference=? AND ?='refunded' RETURNING payment_id
