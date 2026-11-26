-- Aggregate-only, read-only evidence; not a cutover authorization or proof of password login.
CREATE VIEW IF NOT EXISTS migration_cutover_coverage_v1 AS
WITH
a AS (SELECT a.* FROM migration_auth_accounts_stage a WHERE NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=a.user_id)),
s AS (SELECT s.* FROM migration_servers_stage s WHERE NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id)),
p AS (SELECT p.* FROM migration_payments_stage p WHERE NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='payments' AND t.source_id=p.payment_id)),
w AS (SELECT w.* FROM migration_reseller_wallet_stage w WHERE NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='reseller_wallet' AND t.source_id=w.wallet_id))
SELECT 'auth_current' metric,count(*) value FROM a
UNION ALL SELECT 'auth_eligible',count(*) FROM a WHERE email_confirmed=1 AND disabled=0
UNION ALL SELECT 'auth_eligible_verified',count(*) FROM a WHERE email_confirmed=1 AND disabled=0 AND EXISTS(SELECT 1 FROM migration_auth_rsa_stage r WHERE r.user_id=a.user_id AND r.verification_status='verified')
UNION ALL SELECT 'auth_eligible_missing',count(*) FROM a WHERE email_confirmed=1 AND disabled=0 AND NOT EXISTS(SELECT 1 FROM migration_auth_rsa_stage r WHERE r.user_id=a.user_id AND r.verification_status='verified')
UNION ALL SELECT 'servers_current',count(*) FROM s
UNION ALL SELECT 'servers_requiring_credentials',count(*) FROM s WHERE credentials_present=1
UNION ALL SELECT 'servers_with_verified_envelope',count(*) FROM s WHERE credentials_present=1 AND EXISTS(SELECT 1 FROM migration_rsa_export_stage r WHERE r.server_id=s.server_id AND r.verification_status='verified')
UNION ALL SELECT 'servers_with_version_difference',count(*) FROM s JOIN migration_rsa_export_stage r ON r.server_id=s.server_id WHERE s.credentials_present=1 AND r.verification_status='verified' AND (julianday(s.updated_at) IS NULL OR julianday(r.source_updated_at) IS NULL OR abs(julianday(s.updated_at)-julianday(r.source_updated_at))*86400000>1000)
UNION ALL SELECT 'payments_current',count(*) FROM p
UNION ALL SELECT 'payments_missing_matching_finance',count(*) FROM p WHERE NOT EXISTS(SELECT 1 FROM migration_payment_finance_stage f WHERE f.payment_id=p.payment_id AND f.user_id=p.user_id AND f.source_updated_at=p.source_updated_at AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='payment_finance' AND t.source_id=f.payment_id))
UNION ALL SELECT 'wallets_current',count(*) FROM w
UNION ALL SELECT 'wallets_missing_old_finance_snapshot',count(*) FROM w WHERE NOT EXISTS(SELECT 1 FROM migration_finance_wallet_stage f WHERE f.reseller_id=w.reseller_id)
UNION ALL SELECT 'wallets_credit_difference_old_snapshot',count(*) FROM w JOIN migration_finance_wallet_stage f ON f.reseller_id=w.reseller_id WHERE w.credits<>f.credits
UNION ALL SELECT 'cutover_gates_verified',count(*) FROM migration_cutover_requirements WHERE verified=1
UNION ALL SELECT 'cutover_enabled',coalesce(max(enabled),0) FROM migration_cutover_control WHERE id=1;
