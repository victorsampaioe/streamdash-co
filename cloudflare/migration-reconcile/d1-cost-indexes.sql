-- Applied and verified in the migration D1 on 2026-12-16.
-- Latest export status: 4392 rows read before, 1 after.
CREATE INDEX IF NOT EXISTS migration_rsa_export_runs_checked_status
 ON migration_rsa_export_runs(checked_at DESC,status);
