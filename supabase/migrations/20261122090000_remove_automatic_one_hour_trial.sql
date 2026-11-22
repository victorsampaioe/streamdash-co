-- Novos cadastros comuns sem 1 hora gratuita. Nenhuma mudança retroativa
-- em assinaturas pagas, revendedores ou testes promocionais já concedidos.
-- Aplicar à instância de autenticação atualmente em uso antes de considerar
-- a mudança 100% ativa no banco.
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

    -- Indicação permanece válida mesmo se o indicador estiver temporariamente
    -- sem assinatura: o crédito pode ser utilizado na próxima renovação.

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

    -- Teste de 2 dias automático, exclusivo para cadastro novo com indicação.
    INSERT INTO public.subscriptions(user_id, plan, status, started_at, expires_at)
    VALUES (new.id, 'trial', 'trial', now(), now() + interval '2 days')
    ON CONFLICT (user_id) DO NOTHING;
    UPDATE public.profiles SET trial_used = true, signup_bonus_days = 0 WHERE id = new.id;
    UPDATE public.referrals SET status = 'trial_active'
    WHERE referred_id = new.id AND status = 'pending';
  END IF;

  -- Cadastro comum: somente perfil, sem assinatura e sem teste automático.
  -- O usuário poderá navegar em modo demonstração até pagar.
  -- A promoção de indicação de 48h acima permanece separada e válida.
  -- Não marcar trial_used para quem nunca recebeu o teste.

  RETURN new;
END;
$function$
;

-- Runtime/RLS entitlement must agree with the site: legacy default 1-hour
-- trials must not grant operational access even while older signup triggers
-- are being replaced. Existing valid referral promotions (48h) are preserved.
CREATE OR REPLACE FUNCTION public.subscription_is_active(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 SELECT EXISTS (
   SELECT 1 FROM public.subscriptions s
   LEFT JOIN public.profiles p ON p.id=s.user_id
   WHERE s.user_id=_user_id
     AND s.expires_at>now()
     AND (
       (s.status='active' AND s.plan IN ('monthly','yearly','basic','reseller'))
       OR
       (s.status='trial' AND s.plan='trial' AND p.referred_by IS NOT NULL
        AND s.expires_at-s.started_at>=interval '36 hours')
     )
 );
$function$;
