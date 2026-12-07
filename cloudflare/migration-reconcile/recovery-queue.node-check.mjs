// Run with: node --test cloudflare/migration-reconcile/recovery-queue.node-check.mjs (uses node:sqlite, not vitest).
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { refreshRecoveryQueue } from "./recovery-queue.mjs";

function fakeD1() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
    CREATE TABLE migration_cutover_control(id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL);
    CREATE TABLE migration_auth_accounts_stage(user_id TEXT PRIMARY KEY, email_confirmed INTEGER, disabled INTEGER);
    CREATE TABLE migration_auth_rsa_stage(user_id TEXT PRIMARY KEY, verification_status TEXT);
    CREATE TABLE migration_auth_secret_envelopes(user_id TEXT PRIMARY KEY);
    CREATE TABLE migration_shadow_tombstones(source_table TEXT, source_id TEXT, PRIMARY KEY(source_table, source_id));
    CREATE TABLE migration_subscriptions_stage(subscription_id TEXT PRIMARY KEY, user_id TEXT, plan TEXT, status TEXT, expires_at TEXT);
    CREATE TABLE migration_account_recovery_queue(user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT, updated_at TEXT);
    INSERT INTO migration_cutover_control VALUES(1,0);
  `);
  const db = {
    raw: sql,
    prepare: (q) => ({ q }),
    async batch(stmts) {
      sql.exec("BEGIN");
      try {
        const out = stmts.map((s) => ({ meta: { changes: Number(sql.prepare(s.q).run().changes) } }));
        sql.exec("COMMIT");
        return out;
      } catch (e) { sql.exec("ROLLBACK"); throw e; }
    },
  };
  return db;
}
const future = "2099-01-01T00:00:00Z", past = "2000-01-01T00:00:00Z";
function account(db, id, { sub = "monthly", expires = future, rsa = null, queue = null, disabled = 0 } = {}) {
  db.raw.prepare("INSERT INTO migration_auth_accounts_stage VALUES(?,1,?)").run(id, disabled);
  if (sub) db.raw.prepare("INSERT INTO migration_subscriptions_stage VALUES(?,?,?,'active',?)").run("s-" + id, id, sub, expires);
  if (rsa) db.raw.prepare("INSERT INTO migration_auth_rsa_stage VALUES(?,?)").run(id, rsa);
  if (queue) db.raw.prepare("INSERT INTO migration_account_recovery_queue VALUES(?,'missing_imported_credential',?,'x','x')").run(id, queue);
}
const status = (db, id) => db.raw.prepare("SELECT status FROM migration_account_recovery_queue WHERE user_id=?").get(id)?.status;

test("queues paying accounts without a verified credential", async () => {
  const db = fakeD1();
  account(db, "paid-missing");
  account(db, "paid-covered", { rsa: "verified" });
  account(db, "paid-pending-rsa", { rsa: "pending" });
  account(db, "trial", { sub: "trial" });
  account(db, "expired", { expires: past });
  account(db, "free", { sub: null });
  account(db, "disabled", { disabled: 1 });
  const r = await refreshRecoveryQueue(db);
  assert.equal(r.queued, 2);
  assert.equal(status(db, "paid-missing"), "awaiting_verified_delivery");
  assert.equal(status(db, "paid-pending-rsa"), "awaiting_verified_delivery");
  for (const id of ["paid-covered", "trial", "expired", "free", "disabled"]) assert.equal(status(db, id), undefined);
});

test("reopens no_longer_needed when an account pays again, keeps delivery states", async () => {
  const db = fakeD1();
  account(db, "returned", { queue: "no_longer_needed" });
  account(db, "ready", { queue: "delivery_ready" });
  account(db, "done", { queue: "completed" });
  await refreshRecoveryQueue(db);
  assert.equal(status(db, "returned"), "awaiting_verified_delivery");
  assert.equal(status(db, "ready"), "delivery_ready");
  assert.equal(status(db, "done"), "completed");
});

test("closes pending entries that got a credential or stopped paying", async () => {
  const db = fakeD1();
  account(db, "got-rsa", { rsa: "verified", queue: "awaiting_verified_delivery" });
  account(db, "lapsed", { expires: past, queue: "awaiting_verified_delivery" });
  account(db, "tombstoned", { queue: "awaiting_verified_delivery" });
  db.raw.prepare("INSERT INTO migration_shadow_tombstones VALUES('auth_users','tombstoned')").run();
  account(db, "still-needed", { queue: "awaiting_verified_delivery" });
  const r = await refreshRecoveryQueue(db);
  assert.equal(r.closed, 3);
  assert.equal(status(db, "got-rsa"), "no_longer_needed");
  assert.equal(status(db, "lapsed"), "no_longer_needed");
  assert.equal(status(db, "tombstoned"), "no_longer_needed");
  assert.equal(status(db, "still-needed"), "awaiting_verified_delivery");
});

test("does nothing once cutover is enabled", async () => {
  const db = fakeD1();
  db.raw.exec("UPDATE migration_cutover_control SET enabled=1");
  account(db, "paid-missing");
  account(db, "got-rsa", { rsa: "verified", queue: "awaiting_verified_delivery" });
  const r = await refreshRecoveryQueue(db);
  assert.deepEqual(r, { queued: 0, closed: 0 });
  assert.equal(status(db, "got-rsa"), "awaiting_verified_delivery");
});
