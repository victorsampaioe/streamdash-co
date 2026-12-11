import {apiRenewalsAdmin,runApiRenewals} from "./api-renewals.mjs";
// Stream Monitor — WhatsApp IA PRO (white label).
// One WhatsApp channel per paying reseller, each with its own AI and CRM.
//
// FINANCIAL RULE: a channel is created or extended ONLY for an order marked paid
// after Mercado Pago approval, validated by the site (amount, reference, charge id). Every partner call that
// costs days is guarded by an idempotent provision row, so retries never buy twice.
// While `dry_run` is on (default), provisioning is simulated and no partner
// endpoint that costs money is called.

const PARTNER = "https://manager.whapi.cloud";
const GATE = "https://gate.whapi.cloud";
const AUTH_BASE = "https://yiwyfiaqehhmngqngxvx.supabase.co";
const SITE = "https://streammonitor.site";
const SELF = "https://streammonitor-whatsapp-pro.victorsampaio133.workers.dev";
const ORIGINS = new Set(["https://streammonitor.site", "https://www.streammonitor.site"]);
const DAY = 86400_000;
const PERIOD_DAYS = 30;
const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
// Whapi partner tiers (cost per channel/month, cents). 1–9 uses the introductory price.
export const TIERS = [[1, 9, 5900], [10, 20, 5900], [21, 40, 5400], [41, 100, 4900], [101, 249, 4400], [250, 499, 3500], [500, Infinity, 2500]];
const LIMITS = { replyPerMinute: 20, replyPerDay: 1500, inPerChatHour: 30, aiPerDay: 2000 };
const PROFILE_FIELDS = {
  company: 80, logo: 400, assistant: 40, welcome: 600, plans: 2500, payments: 1200, hours: 300,
  faq: 4000, tutorials: 4000, apps: 2500, support: 2500, rules: 1500, tone: 20, human_message: 400,
};

/* ---------------- small helpers ---------------- */
const uuid = () => crypto.randomUUID();
const isUuid = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const clip = (v, n) => String(v ?? "").slice(0, n);
const brDate = (ms) => new Date(ms).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" });
const brl = (c) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((Number(c) || 0) / 100);
const today = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const cors = (origin) => ({
  "access-control-allow-origin": ORIGINS.has(origin) ? origin : "https://streammonitor.site",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "authorization,content-type,x-sm-public-key,apikey",
  "access-control-max-age": "600", "cache-control": "no-store", vary: "Origin",
});
const respond = (body, status, origin) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors(origin) } });
export function tierFor(n) { return TIERS.find(([a, b]) => n >= a && n <= b) || TIERS[0]; }
export function sanitizeProfile(input, prev = {}) {
  const out = { ...prev };
  for (const [k, max] of Object.entries(PROFILE_FIELDS)) {
    if (typeof input?.[k] !== "string") continue;
    let v = input[k].replace(/\u0000/g, "").trim().slice(0, max);
    if (k === "logo" && v && !/^https:\/\/[^\s"'<>]+$/.test(v)) v = "";
    if (k === "tone" && !["amigavel", "profissional", "descontraido"].includes(v)) v = "amigavel";
    out[k] = v;
  }
  return out;
}

/* ---------------- storage ---------------- */
async function cfg(db, key, fallback = null) {
  const r = await db.prepare("SELECT value FROM pro_config WHERE key=?").bind(key).first().catch(() => null);
  return r ? r.value : fallback;
}
async function setCfg(db, key, value) {
  await db.prepare("INSERT INTO pro_config(key,value,updated_ms) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_ms=excluded.updated_ms").bind(key, String(value), Date.now()).run();
}
async function audit(db, owner, kind, detail) {
  await db.prepare("INSERT INTO pro_audit(owner_id,kind,detail,created_ms) VALUES(?,?,?,?)").bind(owner, kind, clip(typeof detail === "string" ? detail : JSON.stringify(detail), 600), Date.now()).run().catch(() => {});
}
async function usage(db, owner, field, n = 1) {
  await db.prepare(`INSERT INTO pro_usage(owner_id,day,${field}) VALUES(?,?,?) ON CONFLICT(owner_id,day) DO UPDATE SET ${field}=${field}+excluded.${field}`).bind(owner, today(), n).run().catch(() => {});
}
async function tenantOf(db, owner) { return db.prepare("SELECT * FROM pro_tenants WHERE owner_id=?").bind(owner).first(); }

/* ---------------- token encryption (AES-GCM, key only in Worker secrets) ---------------- */
async function encKey(env) {
  if (!env.WAPRO_ENC_KEY) throw new Error("enc_key_missing");
  const raw = Uint8Array.from(atob(env.WAPRO_ENC_KEY), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u8) => btoa(String.fromCharCode(...u8));
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encKey(env), new TextEncoder().encode(text)));
  return b64(iv) + "." + b64(ct);
}
async function unseal(env, sealed) {
  const [iv, ct] = String(sealed || "").split(".");
  if (!iv || !ct) return null;
  const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Uint8Array.from(atob(iv), (c) => c.charCodeAt(0)) }, await encKey(env), Uint8Array.from(atob(ct), (c) => c.charCodeAt(0)));
  return new TextDecoder().decode(dec);
}

/* ---------------- HTTP clients ---------------- */
async function partner(env, method, path, body) {
  const res = await fetch(PARTNER + path, {
    method, headers: { authorization: "Bearer " + env.WHAPI_PARTNER_TOKEN, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}
async function gate(token, method, path, body, timeout = 20000) {
  const res = await fetch(GATE + path, {
    method, headers: { authorization: "Bearer " + token, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout),
  });
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("json") ? await res.json().catch(() => null) : null;
  return { ok: res.ok, status: res.status, data, res };
}
async function tenantToken(env, t) { return t?.token_enc ? unseal(env, t.token_enc) : null; }

/* ---------------- notifications ---------------- */
async function notifyAdmin(env, key, body) {
  if (!env.TELEGRAM_DB) return;
  const meta = await env.TELEGRAM_DB.prepare("SELECT value FROM service_meta WHERE key='admin_purchase_alerts_v1'").first().catch(() => null);
  let chatId = null;
  try { chatId = JSON.parse(meta?.value || "{}").chat_id; } catch { /* none */ }
  if (!/^\d{5,20}$/.test(String(chatId || ""))) return;
  const now = Date.now();
  await env.TELEGRAM_DB.prepare("INSERT OR IGNORE INTO direct_telegram_outbox(id,idempotency_key,chat_id,body,status,attempts,next_attempt_ms,created_at_ms) VALUES(?,?,?,?,'pending',0,?,?)")
    .bind(uuid(), ("wapro:" + key).slice(0, 150), String(chatId), clip("🤖 WHATSAPP IA PRO\n\n" + body, 4000), now, now).run().catch(() => {});
}
/** Reseller notice through the main Stream Monitor WhatsApp, only if they opted in there. */
async function notifyReseller(env, owner, key, text) {
  if (!env.WA_DB) return;
  const s = await env.WA_DB.prepare("SELECT phone FROM wa_settings WHERE owner_id=? AND enabled=1").bind(owner).first().catch(() => null);
  if (!s?.phone) return;
  const now = Date.now();
  await env.WA_DB.prepare("INSERT OR IGNORE INTO wa_outbox(id,dedupe_key,owner_id,phone,kind,text,status,attempts,not_before_ms,created_ms) VALUES(?,?,?,?,'alert',?,'queued',0,?,?)")
    .bind(uuid(), ("wapro:" + key).slice(0, 180), owner, s.phone, clip(text, 3000), now, now).run().catch(() => {});
}

/* ---------------- provisioning (cron) ---------------- */
async function pullPaidOrders(env) {
  const db = env.WAPRO_DB, now = Date.now();
  const rows = (await db.prepare("SELECT order_id,owner_id AS owner_user_id,amount_cents,promo,paid_at_ms FROM pro_orders WHERE status='paid' AND paid_at_ms IS NOT NULL AND paid_at_ms>? AND order_id NOT IN (SELECT order_id FROM pro_provisions) ORDER BY paid_at_ms LIMIT 50").bind(now - 60 * DAY).all()).results || [];
  let n = 0;
  for (const o of rows) {
    if (!isUuid(o.order_id) || !isUuid(o.owner_user_id)) continue;
    const t = await tenantOf(db, o.owner_user_id);
    const kind = t?.channel_id ? "renewal" : "new";
    // Manual release (default): nothing is bought until the admin clicks "Liberar".
    const manual = (await cfg(db, "manual_release", "true")) !== "false";
    const ins = await db.prepare("INSERT OR IGNORE INTO pro_provisions(order_id,owner_id,kind,amount_cents,paid_at_ms,status,attempts,next_try_ms,created_ms,updated_ms) VALUES(?,?,?,?,?,?,0,0,?,?)")
      .bind(o.order_id, o.owner_user_id, kind, Number(o.amount_cents), Number(o.paid_at_ms), manual ? "awaiting_release" : "pending", now, now).run();
    if (ins.meta?.changes) {
      n++;
      await audit(db, o.owner_user_id, "payment_confirmed", { order: o.order_id, cents: o.amount_cents, promo: !!o.promo });
      await notifyAdmin(env, "paid:" + o.order_id, `✅ Pagamento confirmado (${kind === "renewal" ? "renovação" : "nova contratação"})\n💵 ${brl(o.amount_cents)}${o.promo ? " (promoção)" : ""}\n👤 ${o.owner_user_id}\nPedido: ${o.order_id}${manual ? "\n\n👉 Compre os dias na Whapi e clique em LIBERAR no Admin · WhatsApp IA PRO." : ""}`);
      if (manual) await notifyReseller(env, o.owner_user_id, "paidwait:" + o.order_id, "✅ Recebemos o pagamento do *WhatsApp IA PRO*! Seu número está sendo liberado; você será avisado assim que estiver pronto para conectar.");
    }
  }
  return n;
}

async function ensureTenant(db, owner) {
  const now = Date.now();
  await db.prepare("INSERT OR IGNORE INTO pro_tenants(owner_id,status,webhook_secret,created_ms,updated_ms) VALUES(?,'provisioning',?,?,?)")
    .bind(owner, [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join(""), now, now).run();
  return tenantOf(db, owner);
}
async function projectId(env) {
  const db = env.WAPRO_DB;
  const saved = await cfg(db, "project_id");
  if (saved) return saved;
  const list = await partner(env, "GET", "/projects");
  const items = Array.isArray(list.data) ? list.data : list.data?.projects || [];
  let id = (items.find((p) => /stream monitor pro/i.test(p?.name || "")) || null)?.id;
  if (!id) {
    const c = await partner(env, "PUT", "/projects", { name: "Stream Monitor PRO" });
    id = c.data?.id || c.data?.projectId;
  }
  if (!id) throw new Error("project_unavailable_" + list.status);
  await setCfg(db, "project_id", id);
  return id;
}
async function partnerSpareDays(env) {
  const r = await partner(env, "GET", "/partners");
  if (!r.ok) throw new Error("partner_info_" + r.status);
  const pwr = Number(r.data?.pwr);
  return Number.isFinite(pwr) ? pwr : null;
}
async function setChannelWebhook(env, t, token) {
  const url = `${SELF}/v1/pro/hook/${t.owner_id}/${t.webhook_secret}`;
  return gate(token, "PATCH", "/settings", { webhooks: [{ url, mode: "body", events: [{ type: "messages", method: "post" }, { type: "users", method: "post" }, { type: "users", method: "delete" }] }] });
}

async function processProvision(env, p) {
  const db = env.WAPRO_DB, now = Date.now();
  const dry = (await cfg(db, "dry_run", "true")) !== "false";
  const t = await ensureTenant(db, p.owner_id);
  const finish = async (status, detail, tenantPatch = {}) => {
    await db.prepare("UPDATE pro_provisions SET status=?,detail=?,updated_ms=? WHERE order_id=?").bind(status, clip(JSON.stringify(detail), 800), Date.now(), p.order_id).run();
    const keys = Object.keys(tenantPatch);
    if (keys.length) await db.prepare(`UPDATE pro_tenants SET ${keys.map((k) => k + "=?").join(",")},updated_ms=? WHERE owner_id=?`).bind(...keys.map((k) => tenantPatch[k]), Date.now(), p.owner_id).run();
  };
  const paidUntil = Math.max(Number(t.paid_until_ms) || 0, now) + PERIOD_DAYS * DAY;
  if (dry) {
    const channel = t.channel_id || "DRYRUN-" + p.owner_id.slice(0, 8).toUpperCase();
    await finish("done", { simulated: true, channel }, { status: "active", channel_id: channel, paid_until_ms: paidUntil, active_till_ms: paidUntil, conn: t.conn || "simulado" });
    await audit(db, p.owner_id, "provision_simulated", { order: p.order_id, kind: p.kind });
    await notifyAdmin(env, "prov:" + p.order_id, `🧪 Provisionamento SIMULADO (modo teste ligado)\n👤 ${p.owner_id}\nNenhum canal pago foi contratado na Whapi.`);
    return;
  }
  if (!env.WHAPI_PARTNER_TOKEN || !env.WAPRO_ENC_KEY) {
    await finish("waiting_config", { reason: "partner_token_missing" }, { status: "waiting_balance" });
    await notifyAdmin(env, "cfg:" + p.order_id, "⚠️ Pedido pago aguardando configuração: falta o token de parceiro na Cloudflare.");
    return;
  }
  // 1) Enough partner days for one more 30-day period? Never buy anything here.
  const spare = await partnerSpareDays(env);
  if (spare !== null && spare < PERIOD_DAYS) {
    await db.prepare("UPDATE pro_provisions SET status='waiting_balance',next_try_ms=?,updated_ms=? WHERE order_id=?").bind(now + 10 * 60_000, now, p.order_id).run();
    if (t.status !== "active") await db.prepare("UPDATE pro_tenants SET status='waiting_balance',updated_ms=? WHERE owner_id=?").bind(now, p.owner_id).run();
    const last = Number(await cfg(db, "balance_alert_ms", 0));
    if (now - last > 6 * 3600_000) {
      await setCfg(db, "balance_alert_ms", now);
      await notifyAdmin(env, "balance:" + Math.floor(now / 3600_000), `🚨 SALDO DE DIAS INSUFICIENTE NA WHAPI\n\nDias disponíveis: ${spare}\nNecessário: ${PERIOD_DAYS}\nHá pedido PAGO aguardando provisionamento (${p.order_id}).\nRecarregue o saldo no painel de parceiro; o sistema conclui sozinho. O cliente NÃO deve ser cobrado de novo.`);
    }
    await notifyReseller(env, p.owner_id, "waitbal:" + p.order_id, "✅ Recebemos o pagamento do *WhatsApp IA PRO*! Estamos preparando o seu número; você será avisado assim que estiver pronto para conectar.");
    return;
  }
  let detail = {};
  try { detail = JSON.parse(p.detail || "{}"); } catch { /* new */ }
  let token = await tenantToken(env, t);
  let channelId = t.channel_id && !t.channel_id.startsWith("DRYRUN") ? t.channel_id : null;

  if (channelId) {
    // Renewal / re-activation: extend the existing channel. Never create a second one.
    const ch = await partner(env, "GET", "/channels/" + channelId);
    if (ch.status === 404) channelId = null;
    else if (!ch.ok) throw new Error("channel_get_" + ch.status);
    else {
      const till = Number(ch.data?.activeTill) || 0;
      if (p.status === "extending" && detail.beforeTill != null && till >= detail.beforeTill + (detail.days - 1) * DAY) {
        // The previous attempt already extended; just record it.
      } else {
        const days = PERIOD_DAYS;
        await db.prepare("UPDATE pro_provisions SET status='extending',detail=?,updated_ms=? WHERE order_id=?").bind(JSON.stringify({ beforeTill: till, days }), Date.now(), p.order_id).run();
        const ex = await partner(env, "POST", `/channels/${channelId}/extend`, { days, comment: "Stream Monitor PRO " + p.order_id.slice(0, 8), amount: p.amount_cents / 100, currency: "BRL" });
        if (ex.status === 402) throw Object.assign(new Error("days_limit"), { balance: true });
        if (!ex.ok) throw new Error("extend_" + ex.status);
      }
      if (ch.data?.mode && ch.data.mode !== "live") await partner(env, "PATCH", `/channels/${channelId}/mode`, { mode: "live" });
      const after = await partner(env, "GET", "/channels/" + channelId);
      const activeTill = Number(after.data?.activeTill) || paidUntil;
      await finish("done", { channel: channelId, activeTill }, { status: "active", paid_until_ms: paidUntil, active_till_ms: activeTill });
      await audit(db, p.owner_id, "channel_extended", { order: p.order_id, channel: channelId, activeTill });
      await notifyAdmin(env, "ext:" + p.order_id, `🔁 Renovação confirmada e canal estendido (+${PERIOD_DAYS} dias)\n👤 ${p.owner_id}\nCanal: ${channelId}`);
      await notifyReseller(env, p.owner_id, "renewed:" + p.order_id, `✅ *WhatsApp IA PRO renovado!* Válido até ${brDate(paidUntil)}.`);
      return;
    }
  }

  // New channel. Idempotent: a previous attempt may already have created it.
  const project = await projectId(env);
  const name = "smpro-" + p.owner_id.slice(0, 8);
  let created = null;
  if (p.status === "creating") {
    const list = await partner(env, "GET", "/channels");
    const items = Array.isArray(list.data) ? list.data : list.data?.channels || [];
    created = items.find((c) => c?.name === name) || null;
  }
  if (!created) {
    await db.prepare("UPDATE pro_provisions SET status='creating',updated_ms=? WHERE order_id=?").bind(Date.now(), p.order_id).run();
    const c = await partner(env, "PUT", "/channels", { name, projectId: project });
    if (c.status === 402) throw Object.assign(new Error("days_limit"), { balance: true });
    if (!c.ok || !c.data?.id) throw new Error("channel_create_" + c.status);
    created = c.data;
  }
  channelId = created.id;
  token = created.token || (await partner(env, "GET", "/channels/" + channelId)).data?.token;
  if (!/^[A-Za-z0-9]{20,64}$/.test(String(token || ""))) throw new Error("channel_token_missing");
  await db.prepare("UPDATE pro_tenants SET channel_id=?,token_enc=?,updated_ms=? WHERE owner_id=?").bind(channelId, await seal(env, token), Date.now(), p.owner_id).run();
  await audit(db, p.owner_id, "channel_created", { order: p.order_id, channel: channelId });
  await partner(env, "PATCH", `/channels/${channelId}/mode`, { mode: "live" });
  const info = await partner(env, "GET", "/channels/" + channelId);
  const remaining = Math.floor(((Number(info.data?.activeTill) || now) - now) / DAY);
  const need = Math.max(0, PERIOD_DAYS - remaining);
  if (need > 0) {
    const ex = await partner(env, "POST", `/channels/${channelId}/extend`, { days: need, comment: "Stream Monitor PRO " + p.order_id.slice(0, 8), amount: p.amount_cents / 100, currency: "BRL" });
    if (!ex.ok && ex.status !== 429) await audit(db, p.owner_id, "extend_warning", { status: ex.status });
  }
  const fresh = await tenantOf(db, p.owner_id);
  await setChannelWebhook(env, fresh, token).catch(() => {});
  const till = Number((await partner(env, "GET", "/channels/" + channelId)).data?.activeTill) || paidUntil;
  await finish("done", { channel: channelId, activeTill: till }, { status: "active", paid_until_ms: paidUntil, active_till_ms: till, conn: "aguardando_qr" });
  await notifyAdmin(env, "new:" + p.order_id, `📱 Novo canal criado\n👤 ${p.owner_id}\nCanal: ${channelId}\nVálido até ${brDate(till)}`);
  await notifyReseller(env, p.owner_id, "ready:" + p.order_id, `✅ *Seu WhatsApp IA PRO está pronto!*\n\nAbra ${SITE}/app/whatsapp-pro, leia o QR Code com o WhatsApp que vai atender seus clientes e configure o seu assistente.`);
  await checkTiers(env);
}

async function runProvisions(env) {
  const db = env.WAPRO_DB, now = Date.now();
  const lock = Number(await cfg(db, "prov_lock", 0));
  if (lock > now) return { skipped: "locked" };
  await setCfg(db, "prov_lock", now + 4 * 60_000);
  let done = 0;
  try {
    const rows = (await db.prepare("SELECT * FROM pro_provisions WHERE status IN('pending','creating','extending','waiting_balance','waiting_config') AND next_try_ms<=? ORDER BY created_ms LIMIT 3").bind(now).all()).results || [];
    for (const p of rows) {
      try { await processProvision(env, p); done++; }
      catch (e) {
        const attempts = (Number(p.attempts) || 0) + 1;
        const balance = !!e?.balance;
        const status = balance ? "waiting_balance" : attempts >= 8 ? "error" : p.status;
        await db.prepare("UPDATE pro_provisions SET attempts=?,status=?,detail=?,next_try_ms=?,updated_ms=? WHERE order_id=?")
          .bind(attempts, status, clip(String(e?.message || e), 300), now + Math.min(60, 2 ** attempts) * 60_000, Date.now(), p.order_id).run();
        await audit(db, p.owner_id, "provision_error", String(e?.message || e));
        if (status === "error" || attempts === 1) await notifyAdmin(env, `err:${p.order_id}:${status}`, `❌ Erro ao provisionar pedido PAGO ${p.order_id}\nTentativa ${attempts}: ${clip(e?.message || e, 200)}\n${status === "error" ? "Precisa de ação manual. O cliente NÃO deve pagar de novo." : "Nova tentativa automática em breve."}`);
      }
    }
  } finally { await setCfg(db, "prov_lock", 0); }
  return { done };
}

/** Tier alerts (price changes must be requested to Whapi; never assumed). Main channel counts. */
async function checkTiers(env) {
  const db = env.WAPRO_DB;
  const active = (await db.prepare("SELECT count(*) n FROM pro_tenants WHERE status='active' AND channel_id NOT LIKE 'DRYRUN%'").first())?.n || 0;
  const total = Number(active) + 1;
  const tier = tierFor(total);
  const last = Number(await cfg(db, "tier_notified_min", 1));
  if (tier[0] > last) {
    await setCfg(db, "tier_notified_min", tier[0]);
    await notifyAdmin(env, "tier:" + tier[0], `🎯 Nova faixa de desconto atingida: ${total} canais ativos (faixa ${tier[0]}–${tier[1] === Infinity ? "∞" : tier[1]}: ${brl(tier[2])}/canal).\nSolicite a alteração de preço à Whapi — o desconto só vale após confirmação deles.`);
  }
}

/** Read-only partner check (no cost): validates the token and records the spare-days balance. */
async function partnerCheck(env) {
  const db = env.WAPRO_DB, now = Date.now();
  if (!env.WHAPI_PARTNER_TOKEN) return "no_token";
  let prev = {};
  try { prev = JSON.parse(await cfg(db, "partner_status", "{}")); } catch { /* none */ }
  if (now - (Number(prev.at) || 0) < 30 * 60_000) return "cached";
  const r = await partner(env, "GET", "/partners");
  const d = r.data && typeof r.data === "object" ? r.data : {};
  const numeric = Object.fromEntries(Object.entries(d).filter(([, v]) => typeof v === "number").slice(0, 12));
  const status = { at: now, ok: r.ok, http: r.status, pwr: Number.isFinite(Number(d.pwr)) ? Number(d.pwr) : null, keys: Object.keys(d).slice(0, 20), numeric };
  await setCfg(db, "partner_status", JSON.stringify(status));
  if (!r.ok && prev.ok !== false) await notifyAdmin(env, "partner-fail:" + Math.floor(now / 3600_000), `⚠️ Token de parceiro da Whapi recusado (HTTP ${r.status}). Confira o secret WHAPI_PARTNER_TOKEN na Cloudflare.`);
  return status.ok ? "ok" : "http_" + r.status;
}

/* ---------------- health, expiry and reminders (cron) ---------------- */
async function healthChecks(env) {
  const db = env.WAPRO_DB, now = Date.now();
  const rows = (await db.prepare("SELECT * FROM pro_tenants WHERE status='active' AND token_enc IS NOT NULL AND (conn_checked_ms IS NULL OR conn_checked_ms<?) ORDER BY coalesce(conn_checked_ms,0) LIMIT 8").bind(now - 5 * 60_000).all()).results || [];
  for (const t of rows) {
    try {
      const token = await tenantToken(env, t);
      const h = await gate(token, "GET", "/health?wakeup=false");
      const text = String(h.data?.status?.text || (h.ok ? "unknown" : "erro_" + h.status)).toUpperCase();
      const phone = String(h.data?.user?.id || "").replace(/\D/g, "") || t.phone;
      const connected = text === "AUTH";
      const was = t.conn === "AUTH";
      await db.prepare("UPDATE pro_tenants SET conn=?,phone=?,conn_checked_ms=?,updated_ms=? WHERE owner_id=?").bind(text, phone || null, now, now, t.owner_id).run();
      if (was && !connected && now - (Number(t.notified_disconnect_ms) || 0) > 6 * 3600_000) {
        await db.prepare("UPDATE pro_tenants SET notified_disconnect_ms=? WHERE owner_id=?").bind(now, t.owner_id).run();
        await audit(db, t.owner_id, "disconnected", text);
        await notifyReseller(env, t.owner_id, `disc:${t.owner_id}:${Math.floor(now / 3600_000)}`, `⚠️ *Seu WhatsApp IA PRO desconectou.*\n\nAbra ${SITE}/app/whatsapp-pro e leia o QR Code de novo para o assistente voltar a responder.`);
        await notifyAdmin(env, `disc:${t.owner_id}:${Math.floor(now / 3600_000)}`, `🔴 Canal desconectado\n👤 ${t.owner_id}\nCanal: ${t.channel_id}`);
      }
    } catch (e) { await audit(db, t.owner_id, "health_error", String(e?.message || e)); }
  }
}
async function expiryAndReminders(env) {
  const db = env.WAPRO_DB, now = Date.now();
  const due = (await db.prepare("SELECT owner_id,paid_until_ms,channel_id FROM pro_tenants WHERE status='active' AND paid_until_ms IS NOT NULL").all()).results || [];
  for (const t of due) {
    const left = Number(t.paid_until_ms) - now;
    if (left <= 0) {
      // Unpaid: suspend. No renewal is bought; the channel simply expires at Whapi.
      await db.prepare("UPDATE pro_tenants SET status='suspended',updated_ms=? WHERE owner_id=? AND status='active'").bind(now, t.owner_id).run();
      await audit(db, t.owner_id, "suspended_unpaid", { paidUntil: t.paid_until_ms });
      await notifyReseller(env, t.owner_id, "expired:" + t.paid_until_ms, `🔕 *Seu WhatsApp IA PRO venceu* e o atendimento automático foi pausado.\n\nSuas configurações e conversas ficam guardadas. Renove em ${SITE}/app/whatsapp-pro para voltar.`);
      await notifyAdmin(env, "expired:" + t.owner_id + ":" + t.paid_until_ms, `⌛ Assinatura vencida (suspensa)\n👤 ${t.owner_id}\nCanal: ${t.channel_id}`);
      continue;
    }
    for (const d of [3, 1]) {
      if (left <= d * DAY && left > (d - 1) * DAY)
        await notifyReseller(env, t.owner_id, `remind:${d}:${t.paid_until_ms}`, `⏰ Seu *WhatsApp IA PRO* vence ${d === 1 ? "amanhã" : `em ${d} dias`} (${brDate(t.paid_until_ms)}).\n\nRenove em ${SITE}/app/whatsapp-pro para o atendimento não parar.`);
    }
  }
}

/* ---------------- tenant assistant (webhook) ---------------- */
const STOP = /^(parar|pare|stop|sair da lista|descadastrar|nao quero (mais )?receber)[!.]*$/;
const HUMAN = /(atendente|humano|falar com (alguem|uma pessoa|o dono|o suporte)|pessoa real|suporte humano)/;

function systemPrompt(p) {
  const tone = { amigavel: "amigável e acolhedor", profissional: "profissional e objetivo", descontraido: "descontraído e simpático" }[p.tone] || "amigável e acolhedor";
  const parts = [
    `Você é ${p.assistant || "o assistente virtual"} da empresa ${p.company || "do assinante"}, atendendo clientes pelo WhatsApp em português do Brasil, com tom ${tone}.`,
    "Responda em no máximo 5 frases curtas. Use *negrito* do WhatsApp com moderação.",
    "Use SOMENTE as informações abaixo. Nunca invente preços, prazos, condições, links ou dados. Se a resposta não estiver nas informações, responda exatamente: NAO_SEI",
    "Nunca peça senha, CPF completo ou dados de cartão. Não confirme pagamentos: diga que a equipe confirma.",
    p.rules ? "Regras do atendimento: " + p.rules : "",
    p.plans ? "PLANOS E PREÇOS:\n" + p.plans : "",
    p.payments ? "FORMAS DE PAGAMENTO:\n" + p.payments : "",
    p.hours ? "HORÁRIO DO ATENDIMENTO HUMANO: " + p.hours : "",
    p.apps ? "APLICATIVOS:\n" + p.apps : "",
    p.tutorials ? "TUTORIAIS DE INSTALAÇÃO:\n" + p.tutorials : "",
    p.support ? "SUPORTE TÉCNICO:\n" + p.support : "",
    p.faq ? "PERGUNTAS FREQUENTES:\n" + p.faq : "",
  ];
  return parts.filter(Boolean).join("\n\n").slice(0, 14000);
}
async function sendAllowed(db, owner) {
  const m = await db.prepare("SELECT count(*) n FROM pro_messages WHERE owner_id=? AND dir='out' AND created_ms>?").bind(owner, Date.now() - 60_000).first();
  if ((m?.n || 0) >= LIMITS.replyPerMinute) return false;
  const d = await db.prepare("SELECT msgs_out FROM pro_usage WHERE owner_id=? AND day=?").bind(owner, today()).first();
  return (d?.msgs_out || 0) < LIMITS.replyPerDay;
}
async function sendText(env, t, token, chatId, waId, text, dir = "out") {
  const db = env.WAPRO_DB;
  if (dir === "out" && !(await sendAllowed(db, t.owner_id))) { await audit(db, t.owner_id, "reply_held", waId); return false; }
  const typing = Math.min(5, Math.max(2, Math.round(String(text).length / 150)));
  const r = await gate(token, "POST", "/messages/text", { to: chatId, body: clip(text, 4000), typing_time: typing, no_link_preview: true });
  const pid = r.data?.message?.id || r.data?.id || null;
  await db.prepare("INSERT INTO pro_messages(id,owner_id,wa_id,dir,text,provider_id,created_ms) VALUES(?,?,?,?,?,?,?)").bind(uuid(), t.owner_id, waId, dir, clip(text, 4000), pid, Date.now()).run();
  await db.prepare("UPDATE pro_chats SET last_out_ms=? WHERE owner_id=? AND wa_id=?").bind(Date.now(), t.owner_id, waId).run();
  await usage(db, t.owner_id, "msgs_out");
  if (!r.ok) await audit(db, t.owner_id, "send_failed", r.status);
  return r.ok;
}
async function aiRun(env, owner, model, input) {
  const db = env.WAPRO_DB;
  const u = await db.prepare("SELECT ai_calls FROM pro_usage WHERE owner_id=? AND day=?").bind(owner, today()).first();
  if ((u?.ai_calls || 0) >= LIMITS.aiPerDay) return null;
  try {
    const r = await env.AI.run(model, input);
    await usage(db, owner, "ai_calls");
    if (r?.usage?.total_tokens) await usage(db, owner, "ai_tokens", Number(r.usage.total_tokens));
    return r;
  } catch (e) { await audit(db, owner, "ai_error", String(e?.message || e)); return null; }
}
async function mediaText(env, t, token, m) {
  // Voice/audio → Whisper; image → short description. Only small files.
  const media = m.voice || m.audio || m.image;
  const id = media?.id;
  if (!id) return null;
  const res = await fetch(GATE + "/media/" + encodeURIComponent(id), { headers: { authorization: "Bearer " + token }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 5 * 1024 * 1024) return null;
  if (m.voice || m.audio) {
    const r = await aiRun(env, t.owner_id, "@cf/openai/whisper", { audio: [...buf] });
    return r?.text ? String(r.text).trim().slice(0, 1500) : null;
  }
  const r = await aiRun(env, t.owner_id, "@cf/llava-hf/llava-1.5-7b-hf", { image: [...buf], prompt: "Descreva em português, em até 3 frases, o que aparece nesta imagem, com foco em mensagens de erro, telas de aplicativo de TV ou comprovantes.", max_tokens: 160 });
  const desc = r?.description || r?.response;
  return desc ? "[imagem enviada pelo cliente: " + String(desc).trim().slice(0, 600) + "]" + (m.image?.caption ? " " + clip(m.image.caption, 300) : "") : null;
}

async function processTenantMessage(env, t, msgId, chatId) {
  const db = env.WAPRO_DB, now = Date.now();
  const token = await tenantToken(env, t);
  if (!token) return;
  const v = await gate(token, "GET", "/messages/" + encodeURIComponent(msgId));
  const m = v.data?.message || v.data;
  if (!v.ok || !m || String(m.chat_id) !== chatId) { await audit(db, t.owner_id, "verify_failed", v.status); return; }
  const waId = chatId.split("@")[0];
  await db.prepare("INSERT INTO pro_chats(owner_id,wa_id,chat_id,name,lead_status,created_ms) VALUES(?,?,?,?,'novo',?) ON CONFLICT(owner_id,wa_id) DO UPDATE SET name=coalesce(excluded.name,pro_chats.name)")
    .bind(t.owner_id, waId, chatId, clip(m.from_name || "", 60) || null, now).run();

  if (m.from_me === true) {
    // Typed by the reseller on the phone (not by us): record it and pause the AI in this chat.
    const ours = m.id ? await db.prepare("SELECT 1 x FROM pro_messages WHERE owner_id=? AND provider_id=?").bind(t.owner_id, m.id).first() : null;
    if (ours) return;
    await db.prepare("INSERT INTO pro_messages(id,owner_id,wa_id,dir,text,provider_id,created_ms) VALUES(?,?,?,?,?,?,?)").bind(uuid(), t.owner_id, waId, "agent", clip(m.text?.body || `[${m.type}]`, 4000), m.id || null, now).run();
    await db.prepare("UPDATE pro_chats SET mode='human',human_since_ms=?,last_out_ms=? WHERE owner_id=? AND wa_id=?").bind(now, now, t.owner_id, waId).run();
    return;
  }
  gate(token, "PUT", "/messages/" + encodeURIComponent(msgId), {}).catch(() => {}); // mark as read
  let text = m.type === "text" ? String(m.text?.body || "") : m.type === "reply" ? String(m.reply?.buttons_reply?.title || m.reply?.list_reply?.title || "") : null;
  if (text === null && ["voice", "audio", "image"].includes(m.type)) text = await mediaText(env, t, token, m).catch(() => null);
  await db.prepare("INSERT INTO pro_messages(id,owner_id,wa_id,dir,text,provider_id,created_ms) VALUES(?,?,?,?,?,?,?)").bind(uuid(), t.owner_id, waId, "in", clip(text ?? `[${m.type}]`, 4000), m.id || null, now).run();
  await db.prepare("UPDATE pro_chats SET last_in_ms=?,unread=unread+1 WHERE owner_id=? AND wa_id=?").bind(now, t.owner_id, waId).run();
  await usage(db, t.owner_id, "msgs_in");

  const chat = await db.prepare("SELECT * FROM pro_chats WHERE owner_id=? AND wa_id=?").bind(t.owner_id, waId).first();
  if (!t.ai_enabled || t.status !== "active") return;
  if (chat.mode === "human") {
    if (now - (Number(chat.human_since_ms) || 0) < 12 * 3600_000) return;
    await db.prepare("UPDATE pro_chats SET mode='bot' WHERE owner_id=? AND wa_id=?").bind(t.owner_id, waId).run();
  }
  const flood = await db.prepare("SELECT count(*) n FROM pro_messages WHERE owner_id=? AND wa_id=? AND dir='in' AND created_ms>?").bind(t.owner_id, waId, now - 3600_000).first();
  if ((flood?.n || 0) > LIMITS.inPerChatHour) return;
  let p = {};
  try { p = JSON.parse(t.profile || "{}"); } catch { /* empty */ }
  if (text === null || !text.trim()) return sendText(env, t, token, chatId, waId, "Recebi sua mensagem! No momento consigo entender textos, áudios e imagens. Pode me explicar por escrito? 😊");
  const nt = norm(text);
  if (STOP.test(nt)) {
    await db.prepare("UPDATE pro_chats SET opted_out=1 WHERE owner_id=? AND wa_id=?").bind(t.owner_id, waId).run();
    return sendText(env, t, token, chatId, waId, "Pronto! Você não vai mais receber mensagens automáticas. Se precisar de algo, é só escrever. 👍");
  }
  if (HUMAN.test(nt)) {
    await db.prepare("UPDATE pro_chats SET mode='human',human_since_ms=?,lead_status=coalesce(lead_status,'novo') WHERE owner_id=? AND wa_id=?").bind(now, t.owner_id, waId).run();
    await notifyReseller(env, t.owner_id, `pro-human:${waId}:${Math.floor(now / 1800_000)}`, `🙋 Um cliente pediu atendimento humano no seu *WhatsApp IA PRO*\n📱 +${waId}${chat.name ? " (" + chat.name + ")" : ""}\nResponda em ${SITE}/app/whatsapp-pro`);
    return sendText(env, t, token, chatId, waId, p.human_message || `Certo! Vou chamar alguém da equipe${p.hours ? " (horário de atendimento: " + p.hours + ")" : ""}. Enquanto isso, as respostas automáticas ficam pausadas. 🙋`);
  }
  const first = await db.prepare("SELECT count(*) n FROM pro_messages WHERE owner_id=? AND wa_id=? AND dir IN('out','agent')").bind(t.owner_id, waId).first();
  if (!first?.n && /^(oi+|ola|bom dia|boa tarde|boa noite|menu|opa|e ai|eai)\b/.test(nt) && p.welcome)
    return sendText(env, t, token, chatId, waId, p.welcome);
  const hist = ((await db.prepare("SELECT dir,text FROM pro_messages WHERE owner_id=? AND wa_id=? ORDER BY created_ms DESC LIMIT 8").bind(t.owner_id, waId).all()).results || []).reverse();
  const messages = [{ role: "system", content: systemPrompt(p) }, ...hist.slice(0, -1).map((h) => ({ role: h.dir === "in" ? "user" : "assistant", content: clip(h.text, 600) })), { role: "user", content: clip(text, 1500) }];
  const r = await aiRun(env, t.owner_id, MODEL, { messages, max_tokens: 300, temperature: 0.2 });
  const out = typeof r?.response === "string" ? r.response.trim() : "";
  if (!out || /NAO_SEI/i.test(out) || /^\s*[{[]/.test(out)) {
    await db.prepare("UPDATE pro_chats SET mode='human',human_since_ms=? WHERE owner_id=? AND wa_id=?").bind(now, t.owner_id, waId).run();
    await notifyReseller(env, t.owner_id, `pro-unknown:${waId}:${Math.floor(now / 1800_000)}`, `❓ O assistente não soube responder um cliente no *WhatsApp IA PRO*\n📱 +${waId}\nResponda em ${SITE}/app/whatsapp-pro`);
    return sendText(env, t, token, chatId, waId, `Boa pergunta! Vou passar para alguém da equipe te responder${p.hours ? " (atendimento: " + p.hours + ")" : ""}. 🙏`);
  }
  return sendText(env, t, token, chatId, waId, clip(out, 1800));
}

async function handleHook(request, env, ctx, owner, secret) {
  const db = env.WAPRO_DB;
  if (!isUuid(owner)) return new Response("no", { status: 404 });
  const t = await tenantOf(db, owner);
  const enc = new TextEncoder();
  if (!t || !secret || secret.length !== t.webhook_secret.length) return new Response("no", { status: 404 });
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(secret)), crypto.subtle.digest("SHA-256", enc.encode(t.webhook_secret))]);
  if (!new Uint8Array(a).every((x, i) => x === new Uint8Array(b)[i])) return new Response("no", { status: 404 });
  const raw = await request.text();
  if (raw.length > 300_000) return new Response("too large", { status: 413 });
  let body;
  try { body = JSON.parse(raw); } catch { return new Response("bad", { status: 400 }); }
  if (t.status !== "active") return Response.json({ ok: true });
  if (body?.event?.type === "users") ctx.waitUntil(db.prepare("UPDATE pro_tenants SET conn_checked_ms=0 WHERE owner_id=?").bind(owner).run().catch(() => {}));
  for (const m of (Array.isArray(body?.messages) ? body.messages : []).slice(0, 20)) {
    const chatId = String(m?.chat_id || ""), id = String(m?.id || "");
    if (!/^\d{8,15}@s\.whatsapp\.net$/.test(chatId) || !/^[A-Za-z0-9._-]{6,128}$/.test(id)) continue;
    if (Date.now() - Number(m.timestamp) * 1000 > 10 * 60_000) continue;
    const ins = await db.prepare("INSERT OR IGNORE INTO pro_inbox(owner_id,msg_id,created_ms) VALUES(?,?,?)").bind(owner, id, Date.now()).run();
    if (!ins.meta?.changes) continue;
    ctx.waitUntil(processTenantMessage(env, t, id, chatId).catch((e) => audit(db, owner, "process_error", String(e?.message || e))));
  }
  return Response.json({ ok: true });
}

/* ---------------- checkout: Mercado Pago Pix through the site's signed bridge ---------------- */
async function salesConfig(db) {
  const rows = (await db.prepare("SELECT key,value FROM pro_config WHERE key IN('sales_enabled','price_cents','promo_cents','promo_slots')").all()).results || [];
  const c = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const price = Math.max(100, Number(c.price_cents) || 9990), promo = Math.max(100, Number(c.promo_cents) || price), slots = Math.max(0, Number(c.promo_slots ?? 10) || 0);
  const used = Number((await db.prepare("SELECT count(DISTINCT owner_id) n FROM pro_orders WHERE paid_at_ms IS NOT NULL").first())?.n || 0);
  return { salesEnabled: c.sales_enabled === "true", priceCents: price, promoCents: promo, promoSlots: slots, promoLeft: Math.max(0, slots - used) };
}
async function priceFor(db, owner, c) {
  const paidBefore = await db.prepare("SELECT 1 x FROM pro_orders WHERE owner_id=? AND paid_at_ms IS NOT NULL LIMIT 1").bind(owner).first();
  return !paidBefore && c.promoLeft > 0 && c.promoCents < c.priceCents ? { cents: c.promoCents, promo: true } : { cents: c.priceCents, promo: false };
}
/** Active paid subscriber (not trial), or reseller with credits. Uses the caller's own session (RLS). */
export async function isSubscriber(request, owner) {
  const headers = { authorization: request.headers.get("authorization") || "", apikey: request.headers.get("x-sm-public-key") || request.headers.get("apikey") || "", accept: "application/json" };
  const get = async (path, init) => {
    const res = await fetch(AUTH_BASE + "/rest/v1/" + path, { headers: { ...headers, ...(init ? { "content-type": "application/json" } : {}) }, ...(init || {}), signal: AbortSignal.timeout(7000) });
    if (!res.ok) throw new Error("entitlement_unavailable");
    return res.json();
  };
  const subs = await get("subscriptions?select=plan,status,expires_at&user_id=eq." + encodeURIComponent(owner));
  if (Array.isArray(subs) && subs.some((x) => x?.status === "active" && x.plan !== "trial" && Date.parse(x.expires_at) > Date.now())) return true;
  const roles = await Promise.all(["reseller", "sub_reseller"].map((role) => get("rpc/has_role", { method: "POST", body: JSON.stringify({ _user_id: owner, _role: role }) })));
  if (!roles.some((r) => r === true)) return false;
  const wallet = await get("reseller_wallet?select=credits&reseller_id=eq." + encodeURIComponent(owner));
  return Array.isArray(wallet) && wallet.some((w) => Number(w.credits) > 0);
}
async function bridgeKey(env) {
  const r = await env.WA_DB.prepare("SELECT value FROM wa_state WHERE key='signing_private_jwk'").first();
  if (!r?.value) throw new Error("no_signing_key");
  return crypto.subtle.importKey("jwk", JSON.parse(r.value), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
async function pixBridge(env, payload) {
  const body = JSON.stringify({ ts: Date.now(), ...payload });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await bridgeKey(env), new TextEncoder().encode(body)));
  const res = await fetch(env.PIX_BRIDGE_URL || SITE + "/api/public/whatsapp/pro-pix", {
    method: "POST", headers: { "content-type": "application/json", "x-wa-signature": [...sig].map((b) => b.toString(16).padStart(2, "0")).join("") }, body, signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error("pix_bridge_" + res.status);
  return data;
}
function orderView(o) {
  if (!o) return null;
  const open = o.status === "awaiting_payment";
  return { orderId: o.order_id, amountCents: o.amount_cents, promo: !!o.promo, status: o.status, createdAt: o.created_ms, paidAt: o.paid_at_ms, expiresAt: o.expires_at_ms ? new Date(o.expires_at_ms).toISOString() : null, pix: open ? o.pix_payload : null, qrImage: open ? o.pix_image : null };
}
/** Marks an order paid only after the site validated amount, reference and charge identity with Mercado Pago. */
export async function reconcileOrder(env, o) {
  const db = env.WAPRO_DB, now = Date.now();
  if (!o || !["awaiting_payment", "expired", "creating"].includes(o.status)) return o;
  const r = await pixBridge(env, { action: "status", orderId: o.order_id, amountCents: Number(o.amount_cents), paymentId: o.mp_payment_id || null });
  if (r.status === "mismatch") {
    await db.prepare("UPDATE pro_orders SET status='needs_review',updated_ms=? WHERE order_id=? AND status<>'paid'").bind(now, o.order_id).run();
    await audit(db, o.owner_id, "payment_mismatch", { order: o.order_id, reason: r.reason });
    await notifyAdmin(env, "mismatch:" + o.order_id, `⚠️ Pix do WhatsApp IA PRO divergente (conferir manualmente)\nPedido: ${o.order_id}\nMotivo: ${clip(r.reason, 120)}`);
  } else if (r.status === "approved" && r.validated === true && /^\d{1,30}$/.test(String(r.paymentId))) {
    await db.prepare("UPDATE pro_orders SET status='paid',mp_payment_id=coalesce(mp_payment_id,?),paid_at_ms=?,last_check_ms=?,updated_ms=? WHERE order_id=? AND status IN('awaiting_payment','expired','creating') AND (mp_payment_id IS NULL OR mp_payment_id=?)")
      .bind(String(r.paymentId), now, now, now, o.order_id, String(r.paymentId)).run();
  } else {
    const expire = o.status === "awaiting_payment" && Number(o.expires_at_ms) && Number(o.expires_at_ms) + 5 * 60_000 < now;
    await db.prepare(`UPDATE pro_orders SET ${expire ? "status='expired'," : ""}last_check_ms=?,updated_ms=? WHERE order_id=? AND status<>'paid'`).bind(now, now, o.order_id).run();
  }
  return db.prepare("SELECT * FROM pro_orders WHERE order_id=?").bind(o.order_id).first();
}
async function reconcileOrders(env) {
  const db = env.WAPRO_DB, now = Date.now();
  const rows = (await db.prepare("SELECT * FROM pro_orders WHERE status='awaiting_payment' OR (status IN('expired','creating') AND updated_ms>?) ORDER BY coalesce(last_check_ms,0) LIMIT 10").bind(now - DAY).all()).results || [];
  let paid = 0;
  for (const o of rows) {
    if (o.status !== "awaiting_payment" && now - (Number(o.last_check_ms) || 0) < 10 * 60_000) continue;
    try { if ((await reconcileOrder(env, o))?.status === "paid") paid++; } catch (e) { await audit(db, o.owner_id, "reconcile_error", String(e?.message || e)); }
  }
  return paid;
}
async function checkoutApi(env, request, path, owner, admin, body, url) {
  const db = env.WAPRO_DB, now = Date.now();
  const sales = await salesConfig(db);
  if (request.method === "GET" && path === "/v1/pro/checkout/ready") {
    let entitled = admin;
    if (!entitled) try { entitled = await isSubscriber(request, owner); } catch { return { status: 503, body: { error: "Não foi possível verificar sua assinatura." } }; }
    const p = await priceFor(db, owner, sales);
    return { body: { salesEnabled: sales.salesEnabled, adminPreview: admin && !sales.salesEnabled, entitled, priceCents: sales.priceCents, promoCents: sales.promoCents, promoLeft: sales.promoLeft, amountCents: p.cents, promo: p.promo } };
  }
  if (request.method === "GET" && path === "/v1/pro/checkout/orders") {
    const rows = (await db.prepare("SELECT * FROM pro_orders WHERE owner_id=? ORDER BY created_ms DESC LIMIT 25").bind(owner).all()).results || [];
    return { body: { items: rows.map(orderView) } };
  }
  if (request.method === "GET" && path === "/v1/pro/checkout/status") {
    const id = url.searchParams.get("orderId") || "";
    if (!isUuid(id)) return { status: 400, body: { error: "Pedido inválido." } };
    let o = await db.prepare("SELECT * FROM pro_orders WHERE order_id=? AND owner_id=?").bind(id, owner).first();
    if (!o) return { status: 404, body: { error: "Pedido não encontrado." } };
    if (["awaiting_payment", "expired", "creating"].includes(o.status) && now - (Number(o.last_check_ms) || 0) > 8000) o = await reconcileOrder(env, o).catch(() => o);
    return { body: orderView(o) };
  }
  if (request.method === "POST" && path === "/v1/pro/checkout/create") {
    if (!sales.salesEnabled && !admin) return { status: 403, body: { error: "As vendas ainda não foram liberadas." } };
    let entitled = admin;
    if (!entitled) try { entitled = await isSubscriber(request, owner); } catch { return { status: 503, body: { error: "Não foi possível verificar sua assinatura. Nenhuma cobrança foi criada." } }; }
    if (!entitled) return { status: 403, body: { error: "Exclusivo para assinantes ativos do Stream Monitor." } };
    if (!isUuid(body?.requestId) || body?.acknowledged !== true) return { status: 400, body: { error: "Confirme que é uma assinatura adicional mensal." } };
    const old = await db.prepare("SELECT * FROM pro_orders WHERE owner_id=? AND request_id=?").bind(owner, body.requestId).first();
    if (old) return { body: orderView(old) };
    const pending = await db.prepare("SELECT * FROM pro_orders WHERE owner_id=? AND status IN('creating','awaiting_payment','needs_review') ORDER BY created_ms DESC LIMIT 1").bind(owner).first();
    if (pending) return { body: orderView(pending) };
    const prov = await db.prepare("SELECT 1 x FROM pro_provisions WHERE owner_id=? AND status NOT IN('done','error') LIMIT 1").bind(owner).first();
    if (prov) return { status: 409, body: { error: "Seu pagamento anterior já foi confirmado e o número está sendo preparado. Não pague novamente." } };
    const p = await priceFor(db, owner, sales);
    const id = uuid();
    await db.prepare("INSERT INTO pro_orders(order_id,owner_id,request_id,amount_cents,promo,status,created_ms,updated_ms) VALUES(?,?,?,?,?,'creating',?,?)").bind(id, owner, body.requestId, p.cents, p.promo ? 1 : 0, now, now).run();
    try {
      const r = await pixBridge(env, { action: "create", orderId: id, owner, amountCents: p.cents });
      if (!/^\d{1,30}$/.test(String(r.paymentId)) || typeof r.pix !== "string") throw new Error("pix_invalid");
      const exp = Date.parse(r.expiresAt) || now + 30 * 60_000;
      await db.prepare("UPDATE pro_orders SET status='awaiting_payment',mp_payment_id=?,pix_payload=?,pix_image=?,expires_at_ms=?,updated_ms=? WHERE order_id=? AND status='creating'").bind(String(r.paymentId), r.pix, typeof r.qrImage === "string" ? r.qrImage : null, exp, Date.now(), id).run();
    } catch (e) {
      await audit(db, owner, "pix_create_error", String(e?.message || e));
      // Kept as 'creating': the cron checks Mercado Pago by reference before anything else.
      return { status: 502, body: { error: "Não foi possível gerar o Pix agora. Confira em 'Meus pedidos' antes de tentar de novo.", charged: false } };
    }
    return { status: 201, body: orderView(await db.prepare("SELECT * FROM pro_orders WHERE order_id=?").bind(id).first()) };
  }
  return { status: 404, body: { error: "not_found" } };
}

/* ---------------- panel API ---------------- */
async function userFromRequest(request) {
  const bearer = request.headers.get("authorization") || "";
  const key = request.headers.get("x-sm-public-key") || request.headers.get("apikey") || "";
  if (!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(bearer) || !/^[A-Za-z0-9._-]{15,4096}$/.test(key)) return null;
  const res = await fetch(AUTH_BASE + "/auth/v1/user", { headers: { authorization: bearer, apikey: key }, signal: AbortSignal.timeout(7000) });
  if (!res.ok) return null;
  const d = await res.json().catch(() => null);
  return isUuid(d?.id) ? d.id : null;
}
async function isAdmin(request, owner) {
  const res = await fetch(AUTH_BASE + "/rest/v1/rpc/has_role", {
    method: "POST", headers: { authorization: request.headers.get("authorization") || "", apikey: request.headers.get("x-sm-public-key") || request.headers.get("apikey") || "", "content-type": "application/json" },
    body: JSON.stringify({ _user_id: owner, _role: "admin" }), signal: AbortSignal.timeout(7000),
  });
  return res.ok && (await res.json().catch(() => false)) === true;
}
function tenantView(t) {
  if (!t) return null;
  let profile = {};
  try { profile = JSON.parse(t.profile || "{}"); } catch { /* empty */ }
  return { status: t.status, connected: t.conn === "AUTH", conn: t.conn, phone: t.phone, paidUntil: t.paid_until_ms, aiEnabled: !!t.ai_enabled, hasChannel: !!t.channel_id, simulated: String(t.channel_id || "").startsWith("DRYRUN"), profile };
}

async function handleApi(request, env, url, origin) {
  const db = env.WAPRO_DB;
  const owner = await userFromRequest(request).catch(() => null);
  if (!owner) return respond({ error: "Entre na sua conta." }, 401, origin);
  const path = url.pathname;
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};

  if (path.startsWith("/v1/pro/checkout/")) {
    const admin = await isAdmin(request, owner).catch(() => false);
    const r = await checkoutApi(env, request, path, owner, admin, body, url);
    return respond(r.body, r.status || 200, origin);
  }
  if (path.startsWith("/v1/pro/admin/")) {
    if (!(await isAdmin(request, owner).catch(() => false))) return respond({ error: "Acesso exclusivo da administração." }, 403, origin);
    return respond(await adminApi(env, path, request.method, body), 200, origin);
  }

  const t = await tenantOf(db, owner);
  if (request.method === "GET" && path === "/v1/pro/me") {
    const st = await db.prepare("SELECT sum(msgs_in) i,sum(msgs_out) o,sum(ai_calls) a FROM pro_usage WHERE owner_id=? AND day>=?").bind(owner, new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10)).first();
    const c = await db.prepare("SELECT count(*) n,sum(mode='human') h,sum(lead_status='cliente') k FROM pro_chats WHERE owner_id=?").bind(owner).first();
    const prov = await db.prepare("SELECT status,detail FROM pro_provisions WHERE owner_id=? ORDER BY created_ms DESC LIMIT 1").bind(owner).first();
    return respond({ tenant: tenantView(t), provisioning: prov?.status || null, stats: { msgsIn: st?.i || 0, msgsOut: st?.o || 0, aiCalls: st?.a || 0, chats: c?.n || 0, waiting: c?.h || 0, customers: c?.k || 0 } }, 200, origin);
  }
  if (!t) return respond({ error: "Contrate o WhatsApp IA PRO para usar esta área." }, 403, origin);
  if (request.method === "POST" && path === "/v1/pro/profile") {
    let prev = {};
    try { prev = JSON.parse(t.profile || "{}"); } catch { /* empty */ }
    const next = sanitizeProfile(body, prev);
    await db.prepare("UPDATE pro_tenants SET profile=?,updated_ms=? WHERE owner_id=?").bind(JSON.stringify(next), Date.now(), owner).run();
    return respond({ ok: true, profile: next }, 200, origin);
  }
  if (request.method === "POST" && path === "/v1/pro/ai") {
    await db.prepare("UPDATE pro_tenants SET ai_enabled=?,updated_ms=? WHERE owner_id=?").bind(body.enabled ? 1 : 0, Date.now(), owner).run();
    return respond({ ok: true }, 200, origin);
  }
  // Everything below needs an active, real channel.
  const live = t.status === "active" && t.token_enc;
  if (request.method === "GET" && path === "/v1/pro/qr") {
    if (!live) return respond({ error: String(t.channel_id || "").startsWith("DRYRUN") ? "Modo de teste: nenhum número real foi contratado." : "Seu número ainda não está liberado." }, 409, origin);
    const token = await tenantToken(env, t);
    const r = await gate(token, "GET", "/users/login?wakeup=true&size=320");
    if (r.status === 409) { await db.prepare("UPDATE pro_tenants SET conn='AUTH',conn_checked_ms=0 WHERE owner_id=?").bind(owner).run(); return respond({ connected: true }, 200, origin); }
    const img = r.data?.base64 || r.data?.qr || null;
    if (!r.ok || typeof img !== "string") return respond({ error: "Não foi possível gerar o QR Code agora. Tente de novo em alguns segundos." }, 502, origin);
    await db.prepare("UPDATE pro_tenants SET conn_checked_ms=0 WHERE owner_id=?").bind(owner).run();
    return respond({ qr: img.startsWith("data:") ? img : "data:image/png;base64," + img, expiresIn: Number(r.data?.expire) || 20 }, 200, origin);
  }
  if (request.method === "GET" && path === "/v1/pro/status") {
    if (!live) return respond({ conn: t.conn, connected: false }, 200, origin);
    const token = await tenantToken(env, t);
    const h = await gate(token, "GET", "/health?wakeup=false");
    const text = String(h.data?.status?.text || "").toUpperCase() || t.conn;
    const phone = String(h.data?.user?.id || "").replace(/\D/g, "") || t.phone;
    await db.prepare("UPDATE pro_tenants SET conn=?,phone=?,conn_checked_ms=? WHERE owner_id=?").bind(text, phone || null, Date.now(), owner).run();
    return respond({ conn: text, connected: text === "AUTH", phone }, 200, origin);
  }
  if (request.method === "POST" && path === "/v1/pro/logout") {
    if (!live) return respond({ error: "Indisponível." }, 409, origin);
    const token = await tenantToken(env, t);
    await gate(token, "POST", "/users/logout", {});
    await db.prepare("UPDATE pro_tenants SET conn='QR',phone=NULL,conn_checked_ms=0 WHERE owner_id=?").bind(owner).run();
    await audit(db, owner, "logout", "painel");
    return respond({ ok: true }, 200, origin);
  }
  if (request.method === "GET" && path === "/v1/pro/chats") {
    const q = clip(url.searchParams.get("q") || "", 60).trim();
    const f = url.searchParams.get("filter") || "all";
    const where = ["c.owner_id=?"], args = [owner];
    if (q) { where.push("(c.name LIKE ? OR c.wa_id LIKE ? OR c.tags LIKE ?)"); args.push(`%${q}%`, `%${q.replace(/\D/g, "") || q}%`, `%${q}%`); }
    if (f === "human") where.push("c.mode='human'");
    if (f === "ai") where.push("c.mode='bot'");
    if (f === "unread") where.push("c.unread>0");
    const rows = (await db.prepare(`SELECT c.wa_id,c.name,c.mode,c.tags,c.notes,c.lead_status,c.last_in_ms,c.last_out_ms,c.unread,c.opted_out,(SELECT text FROM pro_messages m WHERE m.owner_id=c.owner_id AND m.wa_id=c.wa_id ORDER BY created_ms DESC LIMIT 1) last_text FROM pro_chats c WHERE ${where.join(" AND ")} ORDER BY max(coalesce(c.last_in_ms,0),coalesce(c.last_out_ms,0)) DESC LIMIT 100`).bind(...args).all()).results || [];
    return respond({ items: rows }, 200, origin);
  }
  const wa = String(url.searchParams.get("wa") || body.wa || "");
  if (!/^\d{8,15}$/.test(wa)) return respond({ error: "Conversa inválida." }, 400, origin);
  const chat = await db.prepare("SELECT * FROM pro_chats WHERE owner_id=? AND wa_id=?").bind(owner, wa).first();
  if (!chat) return respond({ error: "Conversa não encontrada." }, 404, origin);
  if (request.method === "GET" && path === "/v1/pro/messages") {
    await db.prepare("UPDATE pro_chats SET unread=0 WHERE owner_id=? AND wa_id=?").bind(owner, wa).run();
    const rows = (await db.prepare("SELECT dir,text,created_ms FROM pro_messages WHERE owner_id=? AND wa_id=? ORDER BY created_ms DESC LIMIT 100").bind(owner, wa).all()).results || [];
    return respond({ items: rows.reverse(), chat }, 200, origin);
  }
  if (request.method === "POST" && path === "/v1/pro/send") {
    if (!live) return respond({ error: "Seu número não está ativo." }, 409, origin);
    const text = String(body.text || "").trim();
    if (!text || text.length > 3000) return respond({ error: "Mensagem vazia ou longa demais." }, 400, origin);
    await db.prepare("UPDATE pro_chats SET mode='human',human_since_ms=? WHERE owner_id=? AND wa_id=?").bind(Date.now(), owner, wa).run();
    const ok = await sendText(env, t, await tenantToken(env, t), chat.chat_id, wa, text, "agent");
    return respond({ ok }, ok ? 200 : 502, origin);
  }
  if (request.method === "POST" && path === "/v1/pro/chat") {
    const patch = {};
    if (["bot", "human"].includes(body.mode)) { patch.mode = body.mode; patch.human_since_ms = body.mode === "human" ? Date.now() : null; }
    if (Array.isArray(body.tags)) patch.tags = JSON.stringify(body.tags.map((x) => clip(String(x).trim(), 24)).filter(Boolean).slice(0, 8));
    if (typeof body.notes === "string") patch.notes = clip(body.notes, 2000);
    if (typeof body.name === "string") patch.name = clip(body.name.trim(), 60);
    if (["novo", "interessado", "cliente", "inativo", "perdido"].includes(body.lead_status)) patch.lead_status = body.lead_status;
    const keys = Object.keys(patch);
    if (keys.length) await db.prepare(`UPDATE pro_chats SET ${keys.map((k) => k + "=?").join(",")} WHERE owner_id=? AND wa_id=?`).bind(...keys.map((k) => patch[k]), owner, wa).run();
    return respond({ ok: true }, 200, origin);
  }
  return respond({ error: "not_found" }, 404, origin);
}

async function adminApi(env, path, method, body) {
  const db = env.WAPRO_DB, now = Date.now();
  if(path.startsWith("/v1/pro/admin/api-renewals"))return apiRenewalsAdmin(env,path,method,body);
  if (method === "POST" && path === "/v1/pro/admin/config") {
    const put = (k, v) => setCfg(db, k, v);
    if (typeof body.salesEnabled === "boolean") await put("sales_enabled", body.salesEnabled ? "true" : "false");
    for (const [k, f] of [["price_cents", "priceCents"], ["promo_cents", "promoCents"]]) if (Number.isInteger(body[f]) && body[f] >= 100 && body[f] <= 1_000_000) await put(k, body[f]);
    if (Number.isInteger(body.promoSlots) && body.promoSlots >= 0 && body.promoSlots <= 1000) await put("promo_slots", body.promoSlots);
    if (typeof body.dryRun === "boolean") await setCfg(db, "dry_run", body.dryRun ? "true" : "false");
    if (typeof body.manualRelease === "boolean") await setCfg(db, "manual_release", body.manualRelease ? "true" : "false");
    if (typeof body.goalStart === "string" && Number.isFinite(Date.parse(body.goalStart))) await setCfg(db, "goal_start_ms", Date.parse(body.goalStart));
    await audit(db, null, "admin_config", body);
    return { ok: true };
  }
  if (method === "POST" && path === "/v1/pro/admin/tenant") {
    if (!isUuid(body.owner)) return { error: "invalid" };
    if (body.action === "suspend") await db.prepare("UPDATE pro_tenants SET status='suspended',updated_ms=? WHERE owner_id=?").bind(now, body.owner).run();
    if (body.action === "resume") await db.prepare("UPDATE pro_tenants SET status='active',updated_ms=? WHERE owner_id=? AND paid_until_ms>?").bind(now, body.owner, now).run();
    if (body.action === "release" && isUuid(body.order)) {
      const r = await db.prepare("UPDATE pro_provisions SET status='pending',next_try_ms=0,updated_ms=? WHERE order_id=? AND owner_id=? AND status='awaiting_release'").bind(now, body.order, body.owner).run();
      await audit(db, body.owner, "admin_release", body.order);
      return { ok: !!r.meta?.changes };
    }
    if (body.action === "retry") await db.prepare("UPDATE pro_provisions SET status=CASE WHEN status='error' THEN 'pending' ELSE status END,next_try_ms=0,attempts=0 WHERE owner_id=? AND status IN('error','waiting_balance','waiting_config','pending','creating','extending')").bind(body.owner).run();
    await audit(db, body.owner, "admin_" + body.action, "");
    return { ok: true };
  }
  // overview
  const sales = await salesConfig(db);
  const monthStart = Date.parse(new Date(new Date(now - 3 * 3600_000).toISOString().slice(0, 7) + "-01T03:00:00Z"));
  const [orders, revenue, revenueAll, paidCount] = await Promise.all([
    db.prepare("SELECT status,count(*) n FROM pro_orders GROUP BY status").all(),
    db.prepare("SELECT coalesce(sum(amount_cents),0) c,count(*) n FROM pro_orders WHERE paid_at_ms>=?").bind(monthStart).first(),
    db.prepare("SELECT coalesce(sum(amount_cents),0) c FROM pro_orders WHERE paid_at_ms IS NOT NULL").first(),
    db.prepare("SELECT count(DISTINCT owner_id) n FROM pro_orders WHERE paid_at_ms IS NOT NULL").first(),
  ]);
  const tenants = (await db.prepare("SELECT owner_id,status,channel_id,conn,phone,paid_until_ms,ai_enabled,updated_ms FROM pro_tenants ORDER BY updated_ms DESC LIMIT 200").all()).results || [];
  const real = tenants.filter((t) => t.status === "active" && !String(t.channel_id || "").startsWith("DRYRUN"));
  const activeChannels = real.length + 1; // + main Stream Monitor channel
  const tier = tierFor(activeChannels);
  const goalStart = Number(await cfg(db, "goal_start_ms", 0)) || null;
  const usage = await db.prepare("SELECT sum(ai_calls) a,sum(ai_tokens) t,sum(msgs_in) i,sum(msgs_out) o FROM pro_usage WHERE day>=?").bind(new Date(monthStart).toISOString().slice(0, 10)).first();
  let spare = null, partnerError = null;
  if (env.WHAPI_PARTNER_TOKEN) { try { spare = await partnerSpareDays(env); } catch (e) { partnerError = String(e?.message || e); } }
  const costMonth = real.length * tier[2];
  const aiCostCents = Math.round(((Number(usage?.t) || 0) / 1_000_000) * 0.30 * 550); // rough: ~US$0.30 per 1M tokens, US$1≈R$5,50
  return {
    config: { salesEnabled: sales.salesEnabled, priceCents: sales.priceCents, promoCents: sales.promoCents, promoSlots: sales.promoSlots, dryRun: (await cfg(db, "dry_run", "true")) !== "false", manualRelease: (await cfg(db, "manual_release", "true")) !== "false", goalStart },
    partner: { tokenConfigured: !!env.WHAPI_PARTNER_TOKEN, encKey: !!env.WAPRO_ENC_KEY, spareDays: spare, error: partnerError },
    counts: {
      subscribers: Number(paidCount?.n) || 0,
      active: tenants.filter((t) => t.status === "active").length,
      connected: tenants.filter((t) => t.status === "active" && t.conn === "AUTH").length,
      disconnected: tenants.filter((t) => t.status === "active" && t.conn !== "AUTH").length,
      suspended: tenants.filter((t) => t.status === "suspended").length,
      waitingBalance: tenants.filter((t) => t.status === "waiting_balance").length,
    },
    orders: (orders.results || []), revenueMonthCents: Number(revenue?.c) || 0, paidOrdersMonth: Number(revenue?.n) || 0, revenueTotalCents: Number(revenueAll?.c) || 0,
    costs: { channels: real.length, perChannelCents: tier[2], whapiMonthCents: costMonth, aiTokens: Number(usage?.t) || 0, aiCalls: Number(usage?.a) || 0, aiCostCents, infraNote: "Workers/D1 dentro do plano atual da Cloudflare" },
    marginCents: (Number(revenue?.c) || 0) - costMonth - aiCostCents,
    goal: { activeChannels, target: 10, startMs: goalStart, deadlineMs: goalStart ? goalStart + 90 * DAY : null, daysLeft: goalStart ? Math.max(0, Math.ceil((goalStart + 90 * DAY - now) / DAY)) : null },
    tiers: TIERS.map(([x, y, c]) => ({ from: x, to: y === Infinity ? null : y, cents: c })),
    tenants,
    provisions: (await db.prepare("SELECT * FROM pro_provisions ORDER BY created_ms DESC LIMIT 50").all()).results || [],
    audit: (await db.prepare("SELECT * FROM pro_audit ORDER BY id DESC LIMIT 60").all()).results || [],
  };
}

/* ---------------- entry ---------------- */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const hook = /^\/v1\/pro\/hook\/([0-9a-f-]{36})\/([0-9a-f]{48})$/i.exec(url.pathname);
    if (hook && request.method === "POST") {
      try { return await handleHook(request, env, ctx, hook[1].toLowerCase(), hook[2].toLowerCase()); }
      catch { return Response.json({ ok: false }, { status: 500 }); }
    }
    if (url.pathname === "/health") return Response.json({ ok: true, partner: !!env.WHAPI_PARTNER_TOKEN, enc: !!env.WAPRO_ENC_KEY });
    const origin = request.headers.get("origin") || "";
    if (request.method === "OPTIONS") return ORIGINS.has(origin) ? new Response(null, { status: 204, headers: cors(origin) }) : new Response(null, { status: 403 });
    if (origin && !ORIGINS.has(origin)) return respond({ error: "forbidden_origin" }, 403, origin);
    if (!url.pathname.startsWith("/v1/pro/")) return respond({ error: "not_found" }, 404, origin);
    try { return await handleApi(request, env, url, origin); }
    catch (e) { await audit(env.WAPRO_DB, null, "api_error", String(e?.message || e)).catch(() => {}); return respond({ error: "Não foi possível processar agora." }, 503, origin); }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const db = env.WAPRO_DB;
      const out = {};
      for (const [k, f] of [["partner", partnerCheck], ["orders", reconcileOrders], ["pulled", pullPaidOrders], ["prov", runProvisions], ["health", healthChecks], ["expiry", expiryAndReminders], ["apiRenewals", runApiRenewals]]) {
        try { out[k] = await f(env); } catch (e) { out[k] = "err:" + String(e?.message || e).slice(0, 80); await audit(db, null, "cron_" + k, String(e?.message || e)); }
      }
      await setCfg(db, "last_cron", JSON.stringify({ at: new Date().toISOString(), ...out })).catch(() => {});
    })());
  },
};
