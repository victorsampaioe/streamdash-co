REVOKE EXECUTE ON FUNCTION public.get_performance_ranking(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_performance_ranking(integer) TO authenticated, service_role;