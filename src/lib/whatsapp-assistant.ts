/**
 * Pure helpers for the WhatsApp assistant bridge (site side).
 * The worker signs every request; these only shape and validate data.
 */
export const ASSISTANT_ACTIONS = ["account", "dns", "renew_pix", "renew_pending", "renew_status", "raffle_eligible", "activation_access", "activation_create", "activation_status", "wallet_topup"] as const;
export type AssistantAction = (typeof ASSISTANT_ACTIONS)[number];
export type AssistantRequest = {
  action: AssistantAction;
  owner: string;
  plan?: "monthly" | "quarterly" | "yearly";
  pack?: "credits_10" | "credits_30" | "credits_50";
  appId?: string;
  identifier?: string;
  /** App account password for Gmail apps (CLOUDDY); forwarded once to the sealed checkout, never stored here. */
  appPassword?: string;
  method?: "pix" | "wallet";
  expectedCents?: number;
  requestId?: string;
  orderId?: string;
  amountCents?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REPLAY_MS = 5 * 60_000;

export function parseAssistantRequest(raw: string, now = Date.now()): AssistantRequest | null {
  let body: any;
  try { body = JSON.parse(raw); } catch { return null; }
  const ts = Number(body?.ts);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > REPLAY_MS) return null;
  if (!ASSISTANT_ACTIONS.includes(body?.action) || typeof body?.owner !== "string" || !UUID.test(body.owner)) return null;
  const out: AssistantRequest = { action: body.action, owner: body.owner.toLowerCase() };
  if (body.plan != null) {
    if (!["monthly", "quarterly", "yearly"].includes(body.plan)) return null;
    out.plan = body.plan;
  }
  if (body.pack != null) {
    if (!["credits_10", "credits_30", "credits_50"].includes(body.pack)) return null;
    out.pack = body.pack;
  }
  if (out.action === "activation_create") {
    if (typeof body.appId !== "string" || !/^[A-Za-z0-9_-]{5,90}$/.test(body.appId)) return null;
    if (typeof body.identifier !== "string" || body.identifier.length < 6 || body.identifier.length > 254) return null;
    if (!["pix", "wallet"].includes(body.method)) return null;
    if (typeof body.requestId !== "string" || !UUID.test(body.requestId)) return null;
    const cents = Number(body.expectedCents);
    if (!Number.isSafeInteger(cents) || cents < 100 || cents > 1_000_000) return null;
    Object.assign(out, { appId: body.appId, identifier: body.identifier, method: body.method, requestId: body.requestId.toLowerCase(), expectedCents: cents });
    if (typeof body.appPassword === "string" && body.appPassword.trim().length >= 1 && body.appPassword.length <= 64)
      out.appPassword = body.appPassword.trim();
  }
  if (out.action === "wallet_topup") {
    const cents = Number(body.amountCents);
    if (!Number.isSafeInteger(cents) || cents < 100 || cents > 500_000) return null;
    if (typeof body.requestId !== "string" || !UUID.test(body.requestId)) return null;
    Object.assign(out, { amountCents: cents, requestId: body.requestId.toLowerCase() });
  }
  if (out.action === "activation_status" || out.action === "renew_status") {
    if (typeof body.orderId !== "string" || !UUID.test(body.orderId)) return null;
    out.orderId = body.orderId.toLowerCase();
  }
  return out;
}

type ServerRow = {
  name: string | null; host: string | null; current_status: string | null; dns_status: string | null;
  last_checked_at: string | null; last_latency_ms: number | null; interval_seconds: number | null;
  monitoring_paused: boolean | null; consecutive_failures: number | null;
};
export type DnsView = {
  name: string; host: string; status: "online" | "offline" | "instavel" | "pausado" | "sem_dados";
  latencyMs: number | null; lastCheckedAt: string | null; stale: boolean;
};

/** Never present an old check as current: stale when older than 3 intervals (min 15 min). */
export function dnsView(s: ServerRow, now = Date.now()): DnsView {
  const checked = s.last_checked_at ? Date.parse(s.last_checked_at) : NaN;
  const limit = Math.max(15 * 60_000, 3 * Math.max(30, Number(s.interval_seconds) || 60) * 1000);
  const stale = !Number.isFinite(checked) || now - checked > limit;
  const raw = String(s.current_status || "").toLowerCase();
  let status: DnsView["status"] = "sem_dados";
  if (s.monitoring_paused) status = "pausado";
  else if (stale) status = "sem_dados";
  else if (raw === "down" || raw === "offline") status = "offline";
  else if (raw === "degraded" || raw === "slow" || (Number(s.consecutive_failures) || 0) > 0 || ["unstable", "offline", "down"].includes(String(s.dns_status))) status = "instavel";
  else if (raw === "up" || raw === "online") status = "online";
  return {
    name: String(s.name || s.host || "Servidor").slice(0, 80),
    host: String(s.host || "").slice(0, 120),
    status,
    latencyMs: Number.isFinite(Number(s.last_latency_ms)) && s.last_latency_ms != null ? Math.round(Number(s.last_latency_ms)) : null,
    lastCheckedAt: Number.isFinite(checked) ? new Date(checked).toISOString() : null,
    stale,
  };
}

const ELIGIBLE_PLANS = ["monthly", "quarterly", "yearly", "basic", "reseller", "credits_10"];
/** Same rule as the raffle service: active paid plan, or reseller with credits. */
export function raffleEligible(subs: { plan: string; status: string; expires_at: string }[], reseller: boolean, credits: number, now = Date.now()) {
  if (subs.some((s) => s.status === "active" && ELIGIBLE_PLANS.includes(s.plan) && Date.parse(s.expires_at) > now)) return true;
  return reseller && credits > 0;
}
