-- Read-only regression checks. Run through the database's approved SELECT tool.
-- Every row must return passed=true; clients keep their existing authenticated RPC contract.
SELECT p.oid::regprocedure::text AS signature,
       NOT has_function_privilege('anon', p.oid, 'EXECUTE')
       AND has_function_privilege('authenticated', p.oid, 'EXECUTE') AS passed
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN (
 'get_performance_ranking', 'admin_signup_security_report',
 'get_admin_telegram_delivery_health', 'get_reseller_contact',
 'get_server_perf_history', 'iptv_cluster_diagnostics',
 'prune_redundant_catalog_matches', 'rebuild_iptv_clusters'
)
ORDER BY p.proname;