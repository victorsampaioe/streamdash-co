-- Only data already explicitly made public by the owner. No hosts, credentials,
-- resolver evidence, provider names, or private diagnostics leave the source.
CREATE OR REPLACE FUNCTION public.get_migration_public_server_status(_offset integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
WITH public_rows AS (
 SELECT id,public_slug AS slug,name,description,current_status,last_latency_ms,last_checked_at,ssl_days_remaining,
 dns_status,last_dns_check_at,monitoring_paused,dns_enabled
 FROM public.servers WHERE is_public=true AND public_slug IS NOT NULL
), page AS (
 SELECT * FROM public_rows ORDER BY slug,id OFFSET greatest(0,_offset) LIMIT 10
)
SELECT jsonb_build_object('total_count',(SELECT count(*) FROM public_rows),'records',coalesce((
 SELECT jsonb_agg(jsonb_build_object('slug',p.slug,'server',to_jsonb(p)-'slug','checks',coalesce((
 SELECT jsonb_agg(to_jsonb(c) ORDER BY c.checked_at DESC) FROM (
 SELECT status,checked_at,latency_ms FROM public.checks WHERE server_id=p.id ORDER BY checked_at DESC LIMIT 60
 ) c),'[]'::jsonb)) ORDER BY p.slug,p.id) FROM page p),'[]'::jsonb))
$$;
REVOKE ALL ON FUNCTION public.get_migration_public_server_status(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_migration_public_server_status(integer) TO service_role;
