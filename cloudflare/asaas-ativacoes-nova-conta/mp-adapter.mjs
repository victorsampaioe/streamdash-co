// Mercado Pago provider for the payments worker.
//
// The product modules (app activations, wallet top-ups, TV+ Express, annual DNS)
// were written against Asaas "static Pix" calls. This adapter answers the same
// calls from Mercado Pago, so every existing safety check keeps running:
//   - charge identity: static_qr_id "mpqr_<mp id>" and payment id "pay_mp<mp id>"
//   - amount: products compare value*100 with the stored order amount
//   - reference: products compare externalReference with their own reference
// A payment is reported only when Mercado Pago says "approved" (funds credited);
// it is then shown as Asaas "RECEIVED". Pending charges are invisible, exactly like
// an unpaid Asaas static QR.
//
// Mercado Pago is reached through the site's private bridge (the merchant token
// stays on the site). Old Asaas orders keep using Asaas: routing is by id prefix.

export const MP_QR = "mpqr_";
export const MP_PAY = "pay_mp";
const BRIDGE = "https://streammonitor.site/api/public/payments/mp";
const MP_ID = /^\d{1,30}$/;

export function isMpPath(path) {
  return /(?:mpqr_|pay_mp)\d/.test(String(path || ""));
}
export async function mpEnabled(env) {
  const r = await env.NEW_ASAAS_DB?.prepare("SELECT value FROM merchant_config WHERE key='pix_provider'").first().catch(() => null);
  return r?.value === "mercadopago";
}
export async function mpBridge(env, body) {
  const secret = env.SM_TELEGRAM_PIX_BRIDGE_SECRET;
  if (typeof secret !== "string" || secret.length < 64) throw new Error("mp_bridge_not_configured");
  const res = await fetch(env.MP_BRIDGE_URL || BRIDGE, {
    method: "POST",
    headers: { "content-type": "application/json", "x-sm-payments-bridge": secret },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  const data = await res.json().catch(() => null);
  if (res.status === 404 && body.action === "get") return null;
  if (!res.ok || !data) throw new Error("gateway_http_" + res.status);
  return data;
}
const STATUS = {
  approved: "RECEIVED",
  refunded: "REFUNDED",
  charged_back: "CHARGEBACK_REQUESTED",
  in_mediation: "CHARGEBACK_DISPUTE",
  cancelled: "CANCELLED",
  rejected: "CANCELLED",
};
/** Asaas-shaped payment for an MP charge (only the fields the products read). */
export function asPayment(c) {
  if (!c || !MP_ID.test(String(c.id))) return null;
  return {
    id: MP_PAY + c.id,
    pixQrCodeId: MP_QR + c.id,
    billingType: c.method === "pix" ? "PIX" : String(c.method || "").toUpperCase(),
    value: Number.isFinite(Number(c.amountCents)) ? Number(c.amountCents) / 100 : NaN,
    status: STATUS[c.status] || "PENDING",
    externalReference: c.reference || null,
    customer: null,
  };
}
const empty = () => ({ data: [], hasMore: false, totalCount: 0 });
const visible = (p) => p && p.status !== "PENDING" && p.status !== "CANCELLED";

/** Answers the Asaas-style call `path` from Mercado Pago. */
export async function mpPaymentCall(env, path, options = {}) {
  const method = options.method || "GET";
  const url = new URL("https://x" + path);
  const p = url.pathname;

  if (method === "GET" && p === "/pix/addressKeys")
    return { data: [{ status: "ACTIVE", key: "mercadopago-pix" }], hasMore: false, totalCount: 1 };

  if (method === "POST" && p === "/pix/qrCodes/static") {
    const b = options.body || {};
    const cents = Math.round(Number(b.value) * 100);
    const reference = String(b.externalReference || "");
    if (!Number.isInteger(cents) || cents < 100 || !reference) throw new Error("mp_invalid_charge");
    const seconds = Math.max(1800, Number(b.expirationSeconds) || 1800);
    const c = await mpBridge(env, {
      action: "create", reference, amountCents: cents, description: String(b.description || "Stream Monitor"),
      expiresAt: new Date(Date.now() + seconds * 1000 + 60_000).toISOString(),
    });
    if (!MP_ID.test(String(c.id)) || c.reference !== reference || c.amountCents !== cents) throw new Error("mp_create_mismatch");
    return { id: MP_QR + c.id, payload: c.qr, encodedImage: c.qrBase64, expirationDate: c.expiresAt };
  }

  let m = /^\/pix\/qrCodes\/static\/mpqr_(\d{1,30})$/.exec(p);
  if (method === "DELETE" && m) {
    await mpBridge(env, { action: "cancel", id: m[1] });
    return { deleted: true };
  }

  if (method === "GET" && p === "/payments") {
    const qr = url.searchParams.get("pixQrCodeId") || "";
    m = /^mpqr_(\d{1,30})$/.exec(qr);
    if (m) {
      const pay = asPayment(await mpBridge(env, { action: "get", id: m[1] }));
      return visible(pay) ? { data: [pay], hasMore: false, totalCount: 1 } : empty();
    }
    const ref = url.searchParams.get("externalReference");
    if (ref) {
      const r = await mpBridge(env, { action: "search", reference: ref });
      const items = (Array.isArray(r?.items) ? r.items : []).map(asPayment).filter(visible);
      return { data: items, hasMore: false, totalCount: items.length };
    }
    throw new Error("mp_unsupported_query");
  }

  m = /^\/payments\/pay_mp(\d{1,30})$/.exec(p);
  if (method === "GET" && m) {
    const pay = asPayment(await mpBridge(env, { action: "get", id: m[1] }));
    if (!pay) throw new Error("gateway_http_404");
    return pay;
  }
  // e.g. /payments/{id}/pixQrCode: MP orders always carry their own QR payload.
  throw new Error("mp_unsupported_call");
}

/** Read-only credential check used by the provider probe. */
export async function mpPing(env) {
  try { return (await mpBridge(env, { action: "ping" }))?.ok === true; } catch { return false; }
}
