-- Private read-only migration projection. Resolve exactly the existing owner-specific brand precedence.
CREATE OR REPLACE FUNCTION public.get_migration_vitrine_brands()
RETURNS TABLE(owner_id uuid,name text,logo_url text,whatsapp text,color text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT p.id,
 COALESCE(NULLIF(NULLIF(btrim(b.brand_name),''),'Minha Revenda'),NULLIF(btrim(r.display_name),''),NULLIF(btrim(h.display_name),''),NULLIF(btrim(pl.brand_name),''),NULLIF(btrim(a.app_name),''),NULLIF(btrim(p.full_name),''),'Minha Revenda'),
 COALESCE(NULLIF(btrim(b.logo_url),''),NULLIF(btrim(r.logo_url),''),NULLIF(btrim(h.logo_url),''),NULLIF(btrim(pl.logo_url),''),NULLIF(btrim(a.logo_url),''),'/favicon.ico'),
 COALESCE(NULLIF(btrim(b.whatsapp),''),NULLIF(btrim(r.whatsapp),''),NULLIF(btrim(h.whatsapp),''),NULLIF(btrim(p.whatsapp),''),NULLIF(btrim(p.phone),''),''),
 CASE WHEN c.value ~ '^#[0-9a-fA-F]{6}$' THEN c.value ELSE '#2563eb' END
 FROM public.profiles p
 LEFT JOIN public.promo_brand_settings b ON b.owner_id=p.id
 LEFT JOIN public.reseller_pages r ON r.owner_id=p.id
 LEFT JOIN public.reseller_help_settings h ON h.owner_id=p.id
 LEFT JOIN LATERAL (SELECT brand_name,logo_url,primary_color FROM public.player_settings WHERE profile_id=p.id ORDER BY updated_at DESC LIMIT 1) pl ON true
 LEFT JOIN LATERAL (SELECT app_name,logo_url,primary_color FROM public.reseller_app_config WHERE reseller_id=p.id ORDER BY updated_at DESC LIMIT 1) a ON true
 CROSS JOIN LATERAL (SELECT COALESCE(NULLIF(btrim(b.primary_color),''),NULLIF(btrim(r.primary_color),''),NULLIF(btrim(pl.primary_color),''),NULLIF(btrim(a.primary_color),'')) AS value) c
 ORDER BY p.id;
$$;
REVOKE ALL ON FUNCTION public.get_migration_vitrine_brands() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_migration_vitrine_brands() TO service_role;
