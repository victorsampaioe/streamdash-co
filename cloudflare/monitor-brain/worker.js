/**
 * Stream Monitor — monitor brain (Cloudflare Workers + D1).
 *
 * Port of maintenance.reconcile_cf_http() and the edge-timeout promotion rule
 * (src/lib/edge-timeout-verdict.ts) so server status and incidents can be
 * decided on Cloudflare instead of the Lovable database.
 *
 * Phase 1 runs in SHADOW: it reads edge_http_samples (written every minute by
 * streammonitor-regional-edge) and keeps its own brain_state / brain_incidents.
 * It sends no alerts and writes nothing outside D1 until it is switched on.
 */
const TIMEOUT_ERRORS = new Set(["Timeout de conexão", "Falha de conexão HTTP"]);
const RECENT_SUCCESS_MS = 24 * 60 * 60 * 1000;
const MASS_TIMEOUT_MIN = 10, MASS_TIMEOUT_SHARE = 0.6;
const MIN = 60 * 1000;
const ok2xx = (h) => Number.isInteger(h) && h >= 200 && h <= 299;

export default {
  async scheduled(_event, env, ctx) { ctx.waitUntil(run(env)); },
  async fetch() { return new Response("not found", { status: 404 }); },
};

export async function run(env, now = Date.now()) {
  const db = env.DB;
  const lease = await db.prepare(
    "INSERT INTO dns_worker_meta(key,value) VALUES('brain_lease',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(dns_worker_meta.value AS INTEGER)<?",
  ).bind(String(now + 50_000), now).run();
  if (!lease.meta?.changes) return { skipped: "lease" };

  const [targets, samples, batches, states] = await Promise.all([
    db.prepare("SELECT server_id FROM edge_target_mirror WHERE active=1").all(),
    db.prepare(`SELECT server_id,status,http_status,latency_ms,error,checked_at_ms FROM (
      SELECT s.*,row_number() OVER (PARTITION BY server_id ORDER BY checked_at_ms DESC,id DESC) rn
      FROM edge_http_samples s INDEXED BY edge_http_samples_by_time WHERE region_code='cf-edge' AND checked_at_ms>?) WHERE rn<=3`).bind(now - 40 * MIN).all(),
    db.prepare("SELECT checked_at_ms, COUNT(*) n FROM edge_http_samples WHERE region_code='cf-edge' AND checked_at_ms>? GROUP BY checked_at_ms").bind(now - 40 * MIN).all(),
    db.prepare("SELECT * FROM brain_state").all(),
  ]);
  const active = new Set(targets.results.map((t) => t.server_id));
  const state = new Map(states.results.map((s) => [s.server_id, s]));
  // Seed only servers the brain has never seen (last healthy answer in 24h);
  // the shared D1 must not scan a day of samples every minute.
  const unseen = [...active].filter((id) => !state.has(id) || state.get(id).last_success_ms == null).slice(0, 40);
  const seeds = unseen.length ? await db.prepare(
    "SELECT server_id, MAX(checked_at_ms) at FROM edge_http_samples WHERE server_id IN (SELECT value FROM json_each(?)) AND region_code='cf-edge' AND status='up' AND http_status BETWEEN 200 AND 299 AND checked_at_ms>? GROUP BY server_id",
  ).bind(JSON.stringify(unseen), now - RECENT_SUCCESS_MS).all() : { results: [] };
  const seed = new Map(seeds.results.map((s) => [s.server_id, s.at]));
  const lastSuccess = (id) => state.get(id)?.last_success_ms ?? seed.get(id) ?? null;
  const batchSize = new Map(batches.results.map((b) => [b.checked_at_ms, b.n]));

  // Edge-timeout promotion, decided per report batch exactly like the origin did.
  const isTimeout = (s) => s.status === "unknown" && TIMEOUT_ERRORS.has(s.error || "");
  const wasHealthy = (s) => { const at = lastSuccess(s.server_id); return at !== null && s.checked_at_ms - at <= RECENT_SUCCESS_MS; };
  const eligibleByBatch = new Map();
  for (const s of samples.results) if (isTimeout(s) && wasHealthy(s))
    eligibleByBatch.set(s.checked_at_ms, (eligibleByBatch.get(s.checked_at_ms) || 0) + 1);
  const promote = (s) => {
    if (!isTimeout(s) || !wasHealthy(s)) return s;
    const e = eligibleByBatch.get(s.checked_at_ms) || 0, n = batchSize.get(s.checked_at_ms) || 1;
    if (e >= MASS_TIMEOUT_MIN && e / n > MASS_TIMEOUT_SHARE) return s;
    return { ...s, status: "down" };
  };

  const byServer = new Map();
  for (const s of samples.results) {
    if (!active.has(s.server_id)) continue;
    const list = byServer.get(s.server_id) || [];
    list.push(promote(s));
    byServer.set(s.server_id, list);
  }

  const stmts = [];
  const counts = { up: 0, down: 0, degraded: 0, unknown: 0 };
  let changed = 0, opened = 0, closed = 0;
  for (const [id, list] of byServer) {
    list.sort((x, y) => y.checked_at_ms - x.checked_at_ms);
    const [a, b, c] = list;
    const prev = state.get(id);
    if (!a || a.checked_at_ms <= (prev?.checked_at_ms ?? 0) || a.checked_at_ms <= now - 15 * MIN) continue;
    const previous = prev?.status ?? "unknown";
    const incidentOpen = prev?.incident_id != null;
    let status;
    if (incidentOpen) {
      const startedAt = prev.incident_started_ms ?? 0;
      status = a.status === "up" && b?.status === "up" && ok2xx(a.http_status) && ok2xx(b.http_status)
        && b.checked_at_ms > now - 4 * MIN && a.checked_at_ms - b.checked_at_ms >= 35_000
        && b.checked_at_ms > startedAt ? "up" : "down";
    } else if (a.status === "down" && b?.status === "down" && c?.status === "down" && c.checked_at_ms > now - 35 * MIN) {
      status = "down";
    } else if (a.status === "down") status = "degraded";
    else if (a.status === "up" && previous === "down" && b?.status !== "up") status = "degraded";
    else if (a.status === "up" && ok2xx(a.http_status)) status = "up";
    else if (a.status === "up") status = "degraded";
    else if (a.status === "degraded") status = "degraded";
    else status = "unknown";

    counts[status]++;
    if (status !== previous) changed++;
    const error = status === "up" ? null : (a.error || (a.http_status >= 400 ? "HTTP " + a.http_status : "Falha HTTP observada na Cloudflare"));
    let incidentId = prev?.incident_id ?? null, incidentStarted = prev?.incident_started_ms ?? null;
    if (status === "down" && previous !== "down" && !incidentOpen) {
      opened++;
      incidentStarted = a.checked_at_ms;
      stmts.push(db.prepare("INSERT INTO brain_incidents(server_id,started_at_ms,reason) VALUES(?,?,?)")
        .bind(id, a.checked_at_ms, "Falha HTTP confirmada em três verificações na Cloudflare"));
      incidentId = -1; // resolved to the real id below
    }
    if (status === "up" && incidentOpen) {
      closed++;
      stmts.push(db.prepare("UPDATE brain_incidents SET ended_at_ms=? WHERE server_id=? AND ended_at_ms IS NULL").bind(a.checked_at_ms, id));
      incidentId = null; incidentStarted = null;
    }
    stmts.push(db.prepare(`INSERT INTO brain_state(server_id,status,checked_at_ms,http_status,latency_ms,error,last_success_ms,last_failure_ms,last_change_ms,incident_id,incident_started_ms,updated_at_ms)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(server_id) DO UPDATE SET status=excluded.status,checked_at_ms=excluded.checked_at_ms,
      http_status=excluded.http_status,latency_ms=excluded.latency_ms,error=excluded.error,last_success_ms=excluded.last_success_ms,
      last_failure_ms=excluded.last_failure_ms,last_change_ms=excluded.last_change_ms,incident_id=excluded.incident_id,
      incident_started_ms=excluded.incident_started_ms,updated_at_ms=excluded.updated_at_ms`).bind(
      id, status, a.checked_at_ms, a.http_status ?? null, a.latency_ms ?? null, error,
      status === "up" ? a.checked_at_ms : lastSuccess(id),
      status === "down" && previous !== "down" ? a.checked_at_ms : prev?.last_failure_ms ?? null,
      status !== previous ? a.checked_at_ms : prev?.last_change_ms ?? null,
      incidentId, incidentStarted, now));
  }
  // Link newly opened incidents to their state rows (D1 batches run in order).
  stmts.push(db.prepare(`UPDATE brain_state SET incident_id=(SELECT MAX(i.id) FROM brain_incidents i WHERE i.server_id=brain_state.server_id AND i.ended_at_ms IS NULL)
    WHERE incident_id=-1`));
  const summary = { at: new Date(now).toISOString(), servers: byServer.size, ...counts, changed, opened, closed };
  stmts.push(db.prepare("INSERT INTO brain_runs(at_ms,summary) VALUES(?,?)").bind(now, JSON.stringify(summary)));
  if(Math.floor(now/MIN)%15===0)stmts.push(db.prepare("DELETE FROM brain_runs WHERE at_ms<?").bind(now - 3 * 24 * 60 * MIN));
  for (let i = 0; i < stmts.length; i += 90) await db.batch(stmts.slice(i, i + 90));
  return summary;
}
