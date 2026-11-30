-- Private read-only projection. Existing achievements and their rules are preserved.
CREATE OR REPLACE FUNCTION public.get_migration_achievement_snapshot()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
WITH candidates AS (
 SELECT DISTINCT s.user_id,'yearly_subscriber'::text AS achievement_code,NULL::uuid AS server_id
 FROM public.subscriptions s WHERE s.plan='yearly' AND s.status IN ('active','trial') AND s.expires_at>now()
 UNION ALL
 SELECT s.owner_id,'no_incidents_30d',s.id FROM public.servers s
 WHERE s.created_at<now()-interval '30 days' AND NOT EXISTS(SELECT 1 FROM public.incidents i WHERE i.server_id=s.id AND i.started_at>now()-interval '30 days')
 UNION ALL
 SELECT s.owner_id,'monitoring_100d',s.id FROM public.servers s WHERE s.created_at<now()-interval '100 days'
 UNION ALL
 SELECT s.owner_id,'low_latency',s.id FROM public.servers s
 JOIN (SELECT server_id,AVG(latency_ms) AS latency FROM public.checks WHERE checked_at>now()-interval '24 hours' AND latency_ms IS NOT NULL GROUP BY server_id HAVING AVG(latency_ms)<100) c ON c.server_id=s.id
 UNION ALL
 SELECT s.owner_id,'ssl_always_valid',s.id FROM public.servers s
 WHERE s.created_at<now()-interval '60 days' AND s.ssl_days_remaining>0
 AND NOT EXISTS(SELECT 1 FROM public.checks c WHERE c.server_id=s.id AND c.checked_at>now()-interval '60 days' AND c.ssl_days_remaining<=0)
)
SELECT jsonb_build_object(
 'catalog',COALESCE((SELECT jsonb_agg(jsonb_build_object('code',code,'emoji',emoji,'title',title,'description',description) ORDER BY code) FROM public.achievements),'[]'::jsonb),
 'unlocked',COALESCE((SELECT jsonb_agg(jsonb_build_object('user_id',user_id,'achievement_code',achievement_code,'server_id',server_id,'unlocked_at',unlocked_at)) FROM public.user_achievements),'[]'::jsonb),
 'eligible',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM candidates c WHERE c.user_id IS NOT NULL),'[]'::jsonb)
);
$$;
REVOKE ALL ON FUNCTION public.get_migration_achievement_snapshot() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_migration_achievement_snapshot() TO service_role;
