CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  is_first boolean;
  ref_code text;
  referrer uuid;
  my_code text;
  is_ref_admin boolean;
  requested_username text;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.user_roles) INTO is_first;
  my_code := public.generate_referral_code();
  ref_code := nullif(trim(new.raw_user_meta_data->>'referral_code'), '');
  requested_username := nullif(lower(trim(new.raw_user_meta_data->>'username')), '');

  IF requested_username IS NOT NULL AND requested_username !~ '^[a-z0-9_]{3,24}$' THEN
    RAISE EXCEPTION 'Nome de usuário inválido.';
  END IF;

  IF ref_code IS NOT NULL THEN
    SELECT p.id INTO referrer
    FROM public.profiles p
    WHERE p.referral_code = upper(ref_code)
    LIMIT 1;

    IF referrer = new.id THEN referrer := NULL; END IF;

    IF referrer IS NULL AND NOT is_first THEN
      RAISE EXCEPTION 'Código de indicação inválido ou indicador sem painel ativo.';
    END IF;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, username, referral_code, referred_by)
  VALUES (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.raw_user_meta_data->>'phone',
    requested_username,
    my_code,
    referrer
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, CASE WHEN is_first THEN 'admin'::public.app_role ELSE 'user'::public.app_role END);

  IF referrer IS NOT NULL THEN
    INSERT INTO public.referrals (referrer_id, referred_id, code_used)
    VALUES (referrer, new.id, upper(ref_code))
    ON CONFLICT (referred_id) DO NOTHING;

    -- O teste de indicação só é liberado com e-mail genuinamente confirmado.
    -- Cadastros por e-mail recebem o teste no gatilho de confirmação abaixo.
    IF new.email_confirmed_at IS NOT NULL THEN
      PERFORM public.grant_referral_trial_once(new.id);
    END IF;
  END IF;

  RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.grant_referral_trial_once(_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.referrals
    WHERE referred_id = _user_id AND status = 'pending'
  ) THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND trial_used) THEN
    RETURN;
  END IF;

  INSERT INTO public.subscriptions(user_id, plan, status, started_at, expires_at)
  VALUES (_user_id, 'trial', 'trial', now(), now() + interval '2 days')
  ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.profiles SET trial_used = true, signup_bonus_days = 0 WHERE id = _user_id;
  UPDATE public.referrals SET status = 'trial_active'
  WHERE referred_id = _user_id AND status = 'pending';
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.grant_referral_trial_once(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_referral_trial_once(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_user_email_confirmed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  BEGIN
    PERFORM public.grant_referral_trial_once(new.id);
  EXCEPTION WHEN OTHERS THEN
    -- Nunca bloquear a confirmação do e-mail por falha na promoção.
    RAISE WARNING 'referral trial grant skipped for confirmed user';
  END;
  RETURN new;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.handle_user_email_confirmed() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW
  WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
  EXECUTE FUNCTION public.handle_user_email_confirmed();