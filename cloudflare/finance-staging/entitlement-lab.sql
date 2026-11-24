CREATE TABLE IF NOT EXISTS finance_entitlement_lab_accounts(user_id TEXT PRIMARY KEY CHECK(user_id LIKE 'fixture-%'),credits INTEGER NOT NULL DEFAULT 0 CHECK(credits>=0),is_reseller INTEGER NOT NULL DEFAULT 0 CHECK(is_reseller IN(0,1)),referrer_id TEXT);

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_subs(user_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_accounts(user_id),plan TEXT NOT NULL,status TEXT NOT NULL,started_at TEXT NOT NULL,expires_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_orders(id TEXT PRIMARY KEY CHECK(id LIKE 'fixture-%'),user_id TEXT NOT NULL REFERENCES finance_entitlement_lab_accounts(user_id),plan TEXT NOT NULL CHECK(plan IN ('monthly','quarterly','yearly','credits_10','credits_30','credits_40','credits_50')),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),provider TEXT NOT NULL CHECK(provider='mercadopago'),charge_id TEXT NOT NULL UNIQUE,external_reference TEXT NOT NULL UNIQUE,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','cancelled')));

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_events(event_id TEXT PRIMARY KEY CHECK(event_id LIKE 'fixture-%'),payment_id TEXT NOT NULL UNIQUE REFERENCES finance_entitlement_lab_orders(id),processed_at TEXT NOT NULL CHECK(julianday(processed_at) IS NOT NULL));

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_ledger(payment_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_orders(id),user_id TEXT NOT NULL,amount_cents INTEGER NOT NULL,plan TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_credit_history(payment_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_orders(id),user_id TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0));

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_roles(user_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_accounts(user_id),role TEXT NOT NULL CHECK(role='reseller'));

CREATE TABLE IF NOT EXISTS finance_entitlement_lab_commissions(payment_id TEXT PRIMARY KEY REFERENCES finance_entitlement_lab_orders(id),referrer_id TEXT NOT NULL,referred_id TEXT NOT NULL,amount_cents INTEGER NOT NULL CHECK(amount_cents>0));

CREATE TRIGGER IF NOT EXISTS finance_entitlement_lab_apply AFTER INSERT ON finance_entitlement_lab_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM finance_entitlement_lab_orders WHERE id=NEW.payment_id AND status='pending') THEN RAISE(ABORT,'order_not_pending') END;
 UPDATE finance_entitlement_lab_orders SET status='approved' WHERE id=NEW.payment_id AND status='pending';
 INSERT INTO finance_entitlement_lab_ledger(payment_id,user_id,amount_cents,plan) SELECT id,user_id,amount_cents,plan FROM finance_entitlement_lab_orders WHERE id=NEW.payment_id;
 INSERT INTO finance_entitlement_lab_subs(user_id,plan,status,started_at,expires_at) SELECT user_id,plan,'active',NEW.processed_at,strftime('%Y-%m-%dT%H:%M:%fZ',NEW.processed_at,CASE plan WHEN 'yearly' THEN '+12 months' WHEN 'quarterly' THEN '+3 months' ELSE '+1 month' END,'floor') FROM finance_entitlement_lab_orders WHERE id=NEW.payment_id AND plan IN ('monthly','quarterly','yearly')
 ON CONFLICT(user_id) DO UPDATE SET plan=excluded.plan,status='active',expires_at=strftime('%Y-%m-%dT%H:%M:%fZ',CASE WHEN julianday(finance_entitlement_lab_subs.expires_at)>julianday(NEW.processed_at) THEN finance_entitlement_lab_subs.expires_at ELSE NEW.processed_at END,CASE excluded.plan WHEN 'yearly' THEN '+12 months' WHEN 'quarterly' THEN '+3 months' ELSE '+1 month' END,'floor');
 INSERT INTO finance_entitlement_lab_credit_history(payment_id,user_id,amount) SELECT id,user_id,CASE plan WHEN 'credits_10' THEN 10 WHEN 'credits_30' THEN 30 WHEN 'credits_40' THEN 40 WHEN 'credits_50' THEN 50 END FROM finance_entitlement_lab_orders WHERE id=NEW.payment_id AND plan IN ('credits_10','credits_30','credits_40','credits_50');
 UPDATE finance_entitlement_lab_accounts SET credits=credits+(SELECT amount FROM finance_entitlement_lab_credit_history WHERE payment_id=NEW.payment_id),is_reseller=1 WHERE user_id IN (SELECT user_id FROM finance_entitlement_lab_credit_history WHERE payment_id=NEW.payment_id);
 INSERT OR IGNORE INTO finance_entitlement_lab_roles(user_id,role) SELECT user_id,'reseller' FROM finance_entitlement_lab_credit_history WHERE payment_id=NEW.payment_id;
 INSERT INTO finance_entitlement_lab_commissions(payment_id,referrer_id,referred_id,amount_cents) SELECT p.id,a.referrer_id,p.user_id,CAST(round(p.amount_cents*0.30) AS INTEGER) FROM finance_entitlement_lab_orders p JOIN finance_entitlement_lab_accounts a ON a.user_id=p.user_id JOIN finance_entitlement_lab_accounts ref ON ref.user_id=a.referrer_id WHERE p.id=NEW.payment_id AND p.plan IN ('monthly','quarterly','yearly') AND p.provider='mercadopago' AND a.referrer_id<>a.user_id AND round(p.amount_cents*0.30)>0;
 END;

-- Parameterized provider-confirmed event application (synthetic lab only; caller must authenticate provider).
-- INSERT OR IGNORE INTO finance_entitlement_lab_events(event_id,payment_id,processed_at) SELECT ?,id,? FROM finance_entitlement_lab_orders WHERE id=? AND status='pending' AND amount_cents=? AND provider=? AND charge_id=? AND external_reference=? AND ?='approved'
