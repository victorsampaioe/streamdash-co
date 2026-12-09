// LynxPix provider for the payments worker (app activations, wallet top-ups,
// TV+ Express, annual DNS). Same approach as mp-adapter.mjs: the products keep
// their Asaas-style static-Pix calls and every existing check (charge identity,
// amount, reference) keeps running.
//   charge id "chg_x"  ->  static_qr_id "lxqr_chg_x", payment id "pay_lxchg_x"
// A payment is reported only when LynxPix says PAID (final), shown as "RECEIVED".
//
// Turned on only by the Cloudflare secret LYNXPIX_API_KEY with a LIVE key
// (lynx_live_...). Test keys never switch real sales. Docs: https://lynxpix.cc/docs

export const LX_QR = "lxqr_";
export const LX_PAY = "pay_lx";
const API = "https://lynxpix.cc/api/v1";
const ID = /^[A-Za-z0-9_-]{3,80}$/;

export function isLxPath(path) {
  return /(?:lxqr_|pay_lx)[A-Za-z0-9_-]/.test(String(path || ""));
}
const lynxKey = (env) => String(env.LYNXPIX_API_KEY || "").trim();
export function lynxLive(env) {
  return /^lynx_live_\S{8,}$/.test(lynxKey(env));
}
/** Safe description of the configured key (never the key itself). */
export function lynxKeyKind(env) {
  const raw = String(env.LYNXPIX_API_KEY || ""), k = raw.trim();
  if (!k) return "missing";
  if (k.startsWith("lynx_test_")) return "test";
  if (/^lynx_live_\S{8,}$/.test(k)) return raw === k ? "live" : "live_trimmed";
  if (k.startsWith("lynx_live_")) return "live_bad_format";
  return "unknown_prefix_len" + k.length;
}
export async function lynxRequest(env, method, path, body) {
  if (!lynxKey(env)) throw new Error("lynx_not_configured");
  const res = await fetch(API + path, {
    method,
    headers: { authorization: "Bearer " + lynxKey(env), accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  const json = await res.json().catch(() => null);
  if (res.status === 404) return null;
  if (!res.ok || !json || json.error) throw new Error("gateway_http_" + res.status);
  return json.data ?? null;
}
const STATUS = { PAID: "RECEIVED", REFUNDED: "REFUNDED", CHARGEBACK: "CHARGEBACK_REQUESTED", FAILED: "CANCELLED", CANCELED: "CANCELLED", CANCELLED: "CANCELLED", EXPIRED: "CANCELLED" };
/** Asaas-shaped payment for a LynxPix charge (only the fields the products read). */
export function asLxPayment(c, expectedRef) {
  if (!c || !ID.test(String(c.id))) return null;
  const ref = c.metadata && typeof c.metadata.ref === "string" ? c.metadata.ref : null;
  return {
    id: LX_PAY + c.id,
    pixQrCodeId: LX_QR + c.id,
    billingType: !c.kind || c.kind === "pixQrCode" ? "PIX" : String(c.kind).toUpperCase(),
    value: Number.isInteger(c.amount) ? c.amount / 100 : NaN,
    status: STATUS[String(c.status || "").toUpperCase()] || "PENDING",
    // A reference returned by the provider must be ours; a missing one is tolerated.
    externalReference: ref ?? expectedRef ?? null,
    customer: null,
    devMode: c.devMode === true,
  };
}
const empty = () => ({ data: [], hasMore: false, totalCount: 0 });
const visible = (p) => p && !p.devMode && p.status !== "PENDING" && p.status !== "CANCELLED";

/** Answers the Asaas-style call `path` from LynxPix. */
export async function lxPaymentCall(env, path, options = {}) {
  const method = options.method || "GET";
  const url = new URL("https://x" + path);
  const p = url.pathname;

  if (method === "GET" && p === "/pix/addressKeys")
    return { data: [{ status: "ACTIVE", key: "lynxpix" }], hasMore: false, totalCount: 1 };

  if (method === "POST" && p === "/pix/qrCodes/static") {
    if (!lynxLive(env)) throw new Error("lynx_not_live");
    const b = options.body || {};
    const cents = Math.round(Number(b.value) * 100);
    const ref = String(b.externalReference || "");
    if (!Number.isInteger(cents) || cents < 200 || !ref) throw new Error(cents < 200 ? "lynx_min_amount" : "lynx_invalid_charge");
    const c = await lynxRequest(env, "POST", "/pixQrCode/create", {
      amountCents: cents,
      description: String(b.description || "Stream Monitor").slice(0, 120),
      expiresIn: Math.max(1800, Number(b.expirationSeconds) || 1800) + 60,
      metadata: { ref, source: "streammonitor" },
    });
    if (!c || !ID.test(String(c.id)) || c.amount !== cents || c.devMode === true || typeof c.brCode !== "string") throw new Error("lynx_create_mismatch");
    const img = typeof c.brCodeBase64 === "string" ? c.brCodeBase64.replace(/^data:image\/png;base64,/, "") : null;
    return { id: LX_QR + c.id, payload: c.brCode, encodedImage: img, expirationDate: c.expiresAt || null };
  }

  if (method === "DELETE" && /^\/pix\/qrCodes\/static\/lxqr_/.test(p)) {
    // LynxPix documents no cancel for pixQrCode: the QR stays payable until it expires.
    throw new Error("lynx_cancel_unsupported");
  }

  if (method === "GET" && p === "/payments") {
    const qr = url.searchParams.get("pixQrCodeId") || "";
    const m = /^lxqr_([A-Za-z0-9_-]{3,80})$/.exec(qr);
    if (m) {
      const pay = asLxPayment(await lynxRequest(env, "GET", "/pixQrCode/check?id=" + encodeURIComponent(m[1])));
      return visible(pay) ? { data: [pay], hasMore: false, totalCount: 1 } : empty();
    }
    // LynxPix has no search by reference; charges are always found by their QR id.
    if (url.searchParams.get("externalReference")) return empty();
    throw new Error("lx_unsupported_query");
  }

  const m = /^\/payments\/pay_lx([A-Za-z0-9_-]{3,80})$/.exec(p);
  if (method === "GET" && m) {
    const pay = asLxPayment(await lynxRequest(env, "GET", "/pixQrCode/check?id=" + encodeURIComponent(m[1])));
    if (!pay) throw new Error("gateway_http_404");
    if (pay.devMode) throw new Error("lynx_devmode_payment");
    return pay;
  }
  throw new Error("lx_unsupported_call");
}

/** Read-only credential check (GET /v1/store). */
export async function lynxPing(env) {
  if (!lynxLive(env)) return false;
  try { return !!(await lynxRequest(env, "GET", "/store")); } catch { return false; }
}

/** Verifies X-Lynx-Signature: t=<ts>,v1=<hex HMAC-SHA256 of `${ts}.${raw}`>, max 5 minutes old. */
export async function lynxSignatureOk(env, raw, header) {
  const secret = env.LYNXPIX_WEBHOOK_SECRET;
  if (typeof secret !== "string" || !secret) return null; // not configured: caller treats the hook as a re-check trigger only
  const parts = Object.fromEntries(String(header || "").split(",").map((x) => x.trim().split("=")));
  const ts = Number(parts.t), v1 = String(parts.v1 || "");
  if (!Number.isFinite(ts) || !/^[a-f0-9]{64}$/i.test(v1)) return false;
  const ms = ts > 1e12 ? ts : ts * 1000;
  if (Math.abs(Date.now() - ms) > 5 * 60_000) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(parts.t + "." + raw)));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= hex.charCodeAt(i) ^ v1.toLowerCase().charCodeAt(i);
  return diff === 0;
}
