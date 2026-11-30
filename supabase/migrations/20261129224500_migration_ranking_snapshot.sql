-- Read-only migration export. Never grant this private ownership-bearing projection to browsers.
CREATE OR REPLACE FUNCTION public.get_migration_ranking_snapshot()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 WITH latest AS (
  SELECT DISTINCT ON (s.id) s.id AS server_id,s.owner_id,s.name,y.health_score,y.channels,y.movies,y.series,y.categories,y.latency_ms,y.api_ms,y.synced_at,y.login_ok,y.json_valid,y.error
  FROM public.servers s JOIN public.iptv_syncs y ON y.server_id=s.id
  WHERE y.synced_at>now()-interval '48 hours' ORDER BY s.id,y.synced_at DESC
 ), iptv AS (
  SELECT server_id,owner_id,name,md5(server_id::text||'sm-mask-v1')::uuid AS masked_id,health_score,channels,movies,series,categories,latency_ms,api_ms,synced_at
  FROM latest WHERE login_ok IS TRUE AND json_valid IS TRUE AND error IS NULL AND health_score IS NOT NULL
  ORDER BY health_score DESC NULLS LAST,channels DESC NULLS LAST,server_id LIMIT 100
 ), stability AS (
  SELECT s.id AS server_id,s.owner_id,s.name,'Servidor '||upper(substr(md5(s.id::text||'sm-mask-v1'),1,5)) AS masked_name,
  ROUND(AVG(c.latency_ms)::numeric,0) AS avg_latency_ms,COALESCE(MAX(c.latency_ms),0)::int AS max_latency_ms,
  COUNT(*) FILTER(WHERE c.status<>'up') AS down_count,COUNT(*) AS total_checks,
  ROUND((COUNT(*) FILTER(WHERE c.status<>'up')::numeric/NULLIF(COUNT(*),0))*100+(COALESCE(AVG(c.latency_ms),0)/100),2) AS instability_score
  FROM public.checks c JOIN public.servers s ON s.id=c.server_id
  WHERE c.checked_at>now()-interval '24 hours' GROUP BY s.id,s.name,s.owner_id HAVING COUNT(*)>=3
  ORDER BY instability_score DESC NULLS LAST,s.id LIMIT 10
 )
 SELECT jsonb_build_object('iptv',COALESCE((SELECT jsonb_agg(to_jsonb(i) ORDER BY health_score DESC NULLS LAST,channels DESC NULLS LAST,server_id) FROM iptv i),'[]'::jsonb),'stability',COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY instability_score DESC NULLS LAST,server_id) FROM stability s),'[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.get_migration_ranking_snapshot() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_migration_ranking_snapshot() TO service_role;
