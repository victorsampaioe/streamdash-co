/** Pure helpers for the signed WhatsApp feed (testable without a database). */

export const REMINDER_PLANS = new Set(["monthly", "quarterly", "yearly"]);

/** Calendar days between today and `expiresMs` in Brasília time (0 = today). */
export function daysUntilBr(expiresMs: number, nowMs: number): number {
  const day = (ms: number) => {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
    return Date.parse(p + "T00:00:00Z") / 86400_000;
  };
  return Math.round(day(expiresMs) - day(nowMs));
}

export type SubRow = { id: string; user_id: string; plan: string; status: string; expires_at: string | null };

/** One reminder per user at 3, 1 and 0 days before, and the day after it lapsed. */
export function expiringReminders(rows: SubRow[], nowMs: number) {
  const latest = new Map<string, SubRow>();
  for (const r of rows) {
    if (!r.expires_at) continue;
    const prev = latest.get(r.user_id);
    if (!prev || Date.parse(r.expires_at) > Date.parse(prev.expires_at!)) latest.set(r.user_id, r);
  }
  const out: { owner_id: string; subscription_id: string; expires_at: string; days: number }[] = [];
  for (const r of latest.values()) {
    if (!REMINDER_PLANS.has(r.plan)) continue;
    const expiresMs = Date.parse(r.expires_at!);
    if (!Number.isFinite(expiresMs)) continue;
    const days = daysUntilBr(expiresMs, nowMs);
    if ([3, 1, 0].includes(days) && r.status === "active") out.push({ owner_id: r.user_id, subscription_id: r.id, expires_at: new Date(expiresMs).toISOString(), days });
    else if (days === -1) out.push({ owner_id: r.user_id, subscription_id: r.id, expires_at: new Date(expiresMs).toISOString(), days });
  }
  return out;
}

const UUID = /^[0-9a-f-]{36}$/i;
export function parseFeedRequest(raw: string, nowMs: number) {
  let body: any;
  try { body = JSON.parse(raw); } catch { return null; }
  const ts = Number(body?.ts);
  if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > 5 * 60_000) return null;
  const since = Date.parse(String(body?.since ?? ""));
  if (!Number.isFinite(since) || nowMs - since > 7 * 86400_000) return null;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && UUID.test(x)).slice(0, 2000) : []) as string[];
  return { since: new Date(since).toISOString(), alertOwners: ids(body.alertOwners), reminderOwners: ids(body.reminderOwners), artOwners: ids(body.artOwners) };
}
