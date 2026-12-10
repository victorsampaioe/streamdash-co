-- Daily retention for operational logs (applied 2026-12-10; idempotent: cron.schedule replaces a job with the same name).
-- Keeps 7 days of pg_cron run history and 30 days of execution logs / content scan runs.
-- Never touches customers, payments, orders, auth or the IPTV catalog.
select cron.schedule('streammonitor-log-retention-daily','50 4 * * *',$$
delete from cron.job_run_details where start_time < now() - interval '7 days';
delete from public.core_execution_logs where created_at < now() - interval '30 days' and status <> 'running';
delete from public.content_scan_runs where started_at < now() - interval '30 days';
$$);
