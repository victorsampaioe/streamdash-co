-- New purchases only; historical balances are preserved.
-- This migration records purchase validity and wallet movements. It does NOT debit balances.
CREATE SCHEMA IF NOT EXISTS maintenance;
CREATE TABLE IF NOT EXISTS maintenance.reseller_credit_validity_purchases (
 payment_id uuid PRIMARY KEY,
 reseller_id uuid NOT NULL,
 purchased_credits integer NOT NULL CHECK(purchased_credits>0),
 purchased_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 CHECK(expires_at>purchased_at)
);
CREATE TABLE IF NOT EXISTS maintenance.reseller_credit_wallet_movements (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 reseller_id uuid NOT NULL,
 previous_balance integer NOT NULL,
 new_balance integer NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 CHECK(previous_balance<>new_balance)
);
CREATE INDEX IF NOT EXISTS reseller_credit_validity_owner_idx ON maintenance.reseller_credit_validity_purchases(reseller_id,expires_at);
CREATE INDEX IF NOT EXISTS reseller_credit_wallet_movements_owner_idx ON maintenance.reseller_credit_wallet_movements(reseller_id,id);
REVOKE ALL ON maintenance.reseller_credit_validity_purchases, maintenance.reseller_credit_wallet_movements FROM PUBLIC, anon, authenticated;
ALTER TABLE maintenance.reseller_credit_validity_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance.reseller_credit_wallet_movements ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION maintenance.reseller_credit_expiration(p_quantity integer,p_purchased_at timestamptz)
RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path='' AS $fn$
 SELECT CASE WHEN p_quantity>0 THEN
   ((p_purchased_at AT TIME ZONE 'America/Fortaleza') + CASE WHEN p_quantity>=50 THEN interval '18 months' ELSE interval '6 months' END) AT TIME ZONE 'America/Fortaleza'
 ELSE NULL END
$fn$;
REVOKE ALL ON FUNCTION maintenance.reseller_credit_expiration(integer,timestamptz) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION maintenance.record_reseller_credit_validity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE qty integer; purchased timestamptz;
BEGIN
 IF NEW.status::text<>'approved' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.status::text='approved' THEN RETURN NEW; END IF;
 END IF;
 qty:=CASE NEW.plan::text WHEN 'credits_10' THEN 10 WHEN 'credits_30' THEN 30 WHEN 'credits_40' THEN 40 WHEN 'credits_50' THEN 50 ELSE NULL END;
 IF qty IS NULL THEN RETURN NEW; END IF;
 purchased:=COALESCE(NEW.paid_at,now());
 INSERT INTO maintenance.reseller_credit_validity_purchases(payment_id,reseller_id,purchased_credits,purchased_at,expires_at)
 VALUES(NEW.id,NEW.user_id,qty,purchased,maintenance.reseller_credit_expiration(qty,purchased))
 ON CONFLICT(payment_id) DO NOTHING;
 RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION maintenance.record_reseller_credit_validity() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION maintenance.record_reseller_wallet_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE prev integer; next_balance integer; owner uuid;
BEGIN
 IF TG_OP='INSERT' THEN
  prev:=0;next_balance:=COALESCE(NEW.credits,0);owner:=NEW.reseller_id;
 ELSIF TG_OP='DELETE' THEN
  prev:=COALESCE(OLD.credits,0);next_balance:=0;owner:=OLD.reseller_id;
 ELSE
  prev:=COALESCE(OLD.credits,0);next_balance:=COALESCE(NEW.credits,0);owner:=NEW.reseller_id;
 END IF;
 IF prev<>next_balance THEN
  INSERT INTO maintenance.reseller_credit_wallet_movements(reseller_id,previous_balance,new_balance)
  VALUES(owner,prev,next_balance);
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION maintenance.record_reseller_wallet_movement() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS record_new_reseller_credit_validity ON public.payments;
CREATE TRIGGER record_new_reseller_credit_validity AFTER INSERT OR UPDATE OF status ON public.payments FOR EACH ROW EXECUTE FUNCTION maintenance.record_reseller_credit_validity();
DROP TRIGGER IF EXISTS record_new_reseller_wallet_movement ON public.reseller_wallet;
CREATE TRIGGER record_new_reseller_wallet_movement AFTER INSERT OR UPDATE OF credits OR DELETE ON public.reseller_wallet FOR EACH ROW EXECUTE FUNCTION maintenance.record_reseller_wallet_movement();