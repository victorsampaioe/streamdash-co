// Recovery worklist for paying accounts that have no verified imported password envelope.
// Tracking only: never sends mail, grants login, resets passwords or changes subscriptions.
// Restores the queue refresh that was lost when the deployed Worker replaced commit bc85714c,
// using the paid-subscriber scope from cloudflare/core-api-staging/account-recovery-queue.sql.

const PAID_ACTIVE =
  "EXISTS(SELECT 1 FROM migration_subscriptions_stage s WHERE s.user_id=a.user_id " +
  "AND s.status='active' AND s.plan<>'trial' AND julianday(s.expires_at)>julianday('now') " +
  "AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='subscriptions' AND t.source_id=s.subscription_id))";

const LIVE_ACCOUNT =
  "a.email_confirmed=1 AND a.disabled=0 " +
  "AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=a.user_id)";

const HAS_CREDENTIAL =
  "(EXISTS(SELECT 1 FROM migration_auth_rsa_stage r WHERE r.user_id=a.user_id AND r.verification_status='verified') " +
  "OR EXISTS(SELECT 1 FROM migration_auth_secret_envelopes e WHERE e.user_id=a.user_id))";

const CUTOVER_OFF = "(SELECT enabled FROM migration_cutover_control WHERE id=1)=0";

// Queue (or reopen) paying accounts that still lack a credential.
export const QUEUE_SQL =
  "INSERT INTO migration_account_recovery_queue(user_id,reason,status,created_at,updated_at) " +
  "SELECT a.user_id,'missing_imported_credential','awaiting_verified_delivery',datetime('now'),datetime('now') " +
  "FROM migration_auth_accounts_stage a WHERE " + LIVE_ACCOUNT + " AND " + PAID_ACTIVE +
  " AND NOT " + HAS_CREDENTIAL + " AND " + CUTOVER_OFF + " " +
  "ON CONFLICT(user_id) DO UPDATE SET status='awaiting_verified_delivery',updated_at=datetime('now') " +
  "WHERE migration_account_recovery_queue.status='no_longer_needed'";

// Close pending entries that no longer need recovery (credential arrived, account gone, or no longer paying).
// Never touches delivery_ready or completed entries.
export const CLOSE_SQL =
  "UPDATE migration_account_recovery_queue SET status='no_longer_needed',updated_at=datetime('now') " +
  "WHERE status='awaiting_verified_delivery' AND " + CUTOVER_OFF + " AND NOT EXISTS(" +
  "SELECT 1 FROM migration_auth_accounts_stage a WHERE a.user_id=migration_account_recovery_queue.user_id AND " +
  LIVE_ACCOUNT + " AND " + PAID_ACTIVE + " AND NOT " + HAS_CREDENTIAL + ")";

export async function refreshRecoveryQueue(db) {
  // D1 batches are transactional: both statements commit together or not at all.
  const [queued, closed] = await db.batch([db.prepare(QUEUE_SQL), db.prepare(CLOSE_SQL)]);
  return { queued: queued?.meta?.changes ?? 0, closed: closed?.meta?.changes ?? 0 };
}
