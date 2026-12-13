-- Separate month-free referral campaign. Apply to the EXISTING subscription database.
-- No changes to the recurring 30% commission program.
CREATE TABLE IF NOT EXISTS public.month_referrals (
 referred_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 code_used text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 reward_payment_id uuid UNIQUE REFERENCES public.payments(id) ON DELETE RESTRICT,
 rewarded_at timestamptz,
 reward_expires_at timestamptz,
 refunded_at timestamptz,
 CHECK(referred_id<>referrer_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS month_referrals_referrer_idx ON public.month_referrals(referrer_id,created_at DESC);
--> statement-breakpoint
ALTER TABLE public.month_referrals ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.month_referrals FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
GRANT SELECT ON public.month_referrals TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.month_referrals TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS month_referrals_own_read ON public.month_referrals;
--> statement-breakpoint
CREATE POLICY month_referrals_own_read ON public.month_referrals FOR SELECT TO authenticated USING (referrer_id=(SELECT auth.uid()) OR referred_id=(SELECT auth.uid()));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.month_referral_signup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_code text; v_referrer uuid;
BEGIN
 v_code:=upper(trim(coalesce(NEW.raw_user_meta_data->>'month_referral_code','')));
 IF v_code='' THEN RETURN NEW; END IF;
 IF v_code !~ '^MES-[A-Z0-9]{4,16}$' OR nullif(trim(NEW.raw_user_meta_data->>'referral_code'),'') IS NOT NULL THEN RAISE EXCEPTION 'Convite inválido'; END IF;
 SELECT p.id INTO v_referrer FROM public.profiles p WHERE upper(p.referral_code)=substring(v_code from 5);
 IF v_referrer IS NULL OR v_referrer=NEW.id THEN RAISE EXCEPTION 'Convite inválido'; END IF;
 -- Do not allow a second campaign or an account without its normal profile.
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=NEW.id) OR EXISTS(SELECT 1 FROM public.referrals WHERE referred_id=NEW.id) THEN RAISE EXCEPTION 'Vínculo de indicação inválido'; END IF;
 INSERT INTO public.month_referrals(referred_id,referrer_id,code_used) VALUES(NEW.id,v_referrer,v_code);
 UPDATE public.profiles SET trial_used=true,signup_bonus_days=0 WHERE id=NEW.id;
 DELETE FROM public.subscriptions WHERE user_id=NEW.id AND plan='trial' AND status='trial';
 -- Trusted marker for the independent activation Worker; only admin can edit app metadata.
 UPDATE auth.users SET raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||jsonb_build_object('month_referral',true) WHERE id=NEW.id;
 RETURN NEW;
END; $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.month_referral_signup() FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS zzzz_month_referral_signup ON auth.users;
--> statement-breakpoint
CREATE TRIGGER zzzz_month_referral_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.month_referral_signup();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.month_referral_award() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r public.month_referrals%ROWTYPE; v_expiry timestamptz;
BEGIN
 IF TG_OP='UPDATE' AND NEW.status='refunded' THEN
  UPDATE public.month_referrals SET refunded_at=coalesce(refunded_at,now()) WHERE reward_payment_id=NEW.id;
  RETURN NEW;
 END IF;
 IF NEW.status<>'approved' OR NEW.provider<>'mercadopago' OR NEW.payment_type<>'subscription'
 OR NEW.plan::text NOT IN ('monthly','quarterly','yearly') OR NEW.amount_cents<2500 OR NEW.provider_payment_id IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.status='approved' THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.month_referrals WHERE referred_id=NEW.user_id FOR UPDATE;
 IF NOT FOUND OR r.reward_payment_id IS NOT NULL OR NEW.created_at<r.created_at THEN RETURN NEW; END IF;
 -- The subscription row lock serializes concurrent rewards. Do not fabricate a payment.
 INSERT INTO public.subscriptions(user_id,plan,status,started_at,expires_at)
 VALUES(r.referrer_id,'monthly','active',now(),now()+interval '30 days')
 ON CONFLICT(user_id) DO UPDATE SET
 plan=CASE WHEN public.subscriptions.status='active' AND public.subscriptions.expires_at>now() AND public.subscriptions.plan::text IN ('monthly','quarterly','yearly','basic','reseller') THEN public.subscriptions.plan ELSE EXCLUDED.plan END,
 status='active',
 expires_at=greatest(coalesce(public.subscriptions.expires_at,now()),now())+interval '30 days',
 updated_at=now()
 RETURNING expires_at INTO v_expiry;
 UPDATE public.month_referrals SET reward_payment_id=NEW.id,rewarded_at=now(),reward_expires_at=v_expiry WHERE referred_id=r.referred_id;
 RETURN NEW;
END; $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.month_referral_award() FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS on_payment_month_referral ON public.payments;
--> statement-breakpoint
CREATE TRIGGER on_payment_month_referral AFTER INSERT OR UPDATE OF status ON public.payments FOR EACH ROW EXECUTE FUNCTION public.month_referral_award();

--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.validate_month_referral_code(_code text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(_code ~ '^MES-[A-Z0-9]{4,16}$' AND EXISTS(SELECT 1 FROM public.profiles WHERE upper(referral_code)=substring(_code from 5)),false);
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.validate_month_referral_code(text) FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.validate_month_referral_code(text) TO service_role;
