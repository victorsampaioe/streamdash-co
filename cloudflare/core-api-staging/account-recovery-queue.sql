-- Recovery tracking only. Never grants login, resets passwords, or changes subscription.
CREATE TABLE IF NOT EXISTS migration_account_recovery_queue (
 user_id TEXT PRIMARY KEY REFERENCES migration_auth_accounts_stage(user_id),
 reason TEXT NOT NULL CHECK(reason='missing_imported_credential'),
 status TEXT NOT NULL CHECK(status IN ('awaiting_verified_delivery','delivery_ready','completed','no_longer_needed')),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO migration_account_recovery_queue(user_id,reason,status,created_at,updated_at)
SELECT a.user_id,'missing_imported_credential','awaiting_verified_delivery',datetime('now'),datetime('now')
FROM migration_auth_accounts_stage a
LEFT JOIN migration_auth_rsa_stage r ON r.user_id=a.user_id
WHERE a.email_confirmed=1 AND a.disabled=0 AND r.user_id IS NULL
AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=a.user_id)
AND EXISTS(SELECT 1 FROM migration_subscriptions_stage s WHERE s.user_id=a.user_id AND s.status='active' AND s.plan<>'trial' AND julianday(s.expires_at)>julianday('now') AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='subscriptions' AND t.source_id=s.subscription_id));