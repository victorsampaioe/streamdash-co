-- Server-side entitlement for the Radar Inteligente DNS.
-- The RPC trusts ONLY auth.uid(), never a caller-provided account ID.
CREATE OR REPLACE FUNCTION public.radar_current_user_entitled()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
 SELECT CASE WHEN auth.uid() IS NULL THEN FALSE ELSE
   public.has_role(auth.uid(),'admin'::public.app_role)
   OR (
     (
       public.has_role(auth.uid(),'reseller'::public.app_role)
       OR public.has_role(auth.uid(),'sub_reseller'::public.app_role)
       OR COALESCE((SELECT p.is_reseller FROM public.profiles p WHERE p.id=auth.uid()),FALSE)
     )
     AND GREATEST(
       COALESCE((SELECT p.credits FROM public.profiles p WHERE p.id=auth.uid()),0),
       COALESCE((SELECT rw.credits FROM public.reseller_wallet rw WHERE rw.reseller_id=auth.uid()),0)
     ) > 0
   )
   OR EXISTS (
     SELECT 1 FROM public.subscriptions s
     LEFT JOIN public.profiles p ON p.id=s.user_id
     WHERE s.user_id=auth.uid()
       AND s.expires_at>now()
       AND (
         (s.status='active' AND s.plan IN ('monthly','yearly','basic','reseller'))
         OR (s.status='trial' AND s.plan='trial' AND p.referred_by IS NOT NULL
             AND s.expires_at-s.started_at>=interval '36 hours')
       )
   )
 END;
$function$;
REVOKE ALL ON FUNCTION public.radar_current_user_entitled() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.radar_current_user_entitled() FROM anon;
GRANT EXECUTE ON FUNCTION public.radar_current_user_entitled() TO authenticated;
