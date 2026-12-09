// Offline conversation simulator (no real Whapi, site, Pix or D1). Usage: node cloudflare/whatsapp/assistant.sim.mjs "oi | 1 | quero ativar smartone"
import { DatabaseSync } from "node:sqlite";
const A = await import(new URL("./assistant.mjs", import.meta.url));
function d1(db) {
  return { prepare(sql) { let params = []; const st = { bind(...p) { params = p; return st; },
    async first() { return db.prepare(sql).get(...params) ?? null; },
    async all() { return { results: db.prepare(sql).all(...params) }; },
    async run() { const r = db.prepare(sql).run(...params); return { meta: { changes: Number(r.changes) } }; } }; return st; } };
}
const wa = new DatabaseSync(":memory:");
wa.exec("CREATE TABLE wa_state(key TEXT PRIMARY KEY,value TEXT,updated_ms INTEGER); CREATE TABLE wa_settings(owner_id TEXT PRIMARY KEY, phone TEXT, enabled INTEGER DEFAULT 1, updated_ms INTEGER); CREATE TABLE wa_outbox(id TEXT, phone TEXT, kind TEXT, status TEXT, last_error TEXT); CREATE TABLE wa_contacts(phone TEXT PRIMARY KEY, wa_id TEXT, status TEXT, checked_ms INTEGER);");
for (const s of A.SCHEMA) wa.exec(s);
const OWNER = "ce0adb32-7f35-42cb-9605-539d0ef2e2dd";
if (!process.env.UNLINKED) wa.prepare("INSERT INTO wa_settings(owner_id,phone) VALUES(?,?)").run(OWNER, "5585998545009");
wa.prepare("INSERT INTO wa_state VALUES('ai_config',?,0)").run(JSON.stringify({ enabled: false, testNumbers: ["558598545009"] }));
const app = new DatabaseSync(":memory:");
app.exec("CREATE TABLE app_catalog(app_id TEXT, name TEXT, sale_price_cents INTEGER, logo_url TEXT, custom_logo_url TEXT, is_active INTEGER)");
for (const [id, n, c] of [["s1", "SMARTONE IPTV", 1299], ["ibo", "IBO PLAYER", 1270], ["ibp", "IBO PRO", 1299], ["1704893723251x643314035887587760", "CLOUDDY", 1850]]) app.prepare("INSERT INTO app_catalog VALUES(?,?,?,?,NULL,1)").run(id, n, c, "https://x/logo.png");
const asaas = new DatabaseSync(":memory:");
asaas.exec("CREATE TABLE activation_wallet_config(key TEXT,value TEXT); INSERT INTO activation_wallet_config VALUES('enabled','true'); CREATE TABLE activation_wallet_ledger(id TEXT, owner_user_id TEXT, kind TEXT, reference_id TEXT, delta_cents INTEGER, created_at_ms INTEGER); CREATE TABLE activation_wallet_holds(owner_user_id TEXT); CREATE TABLE pix_orders(order_id TEXT, owner_user_id TEXT, app_id TEXT, mac_normalized TEXT, amount_cents INTEGER, status TEXT, created_at_ms INTEGER, paid_at_ms INTEGER); CREATE TABLE activation_wallet_topups(id TEXT, status TEXT);");
asaas.prepare("INSERT INTO activation_wallet_ledger VALUES('l1',?,'topup','t1',2000,?)").run(OWNER, Date.now() - 1000);
const sent = [], siteCalls = [], msgs = {};
let n = 0;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.includes("gate.whapi.cloud/messages/text") || url.includes("gate.whapi.cloud/messages/image")) { const b = JSON.parse(init.body); sent.push(b.body ?? ("[IMG] " + b.caption)); return Response.json({ sent: true, message: { id: "x" } }); }
  if (url.includes("gate.whapi.cloud/messages/")) { const id = decodeURIComponent(url.split("/messages/")[1]); return Response.json(msgs[id]); }
  if (url.includes("/assistant")) {
    const b = JSON.parse(init.body); siteCalls.push(b);
    if (b.action === "account") return Response.json({ found: true, name: "Victor", subscription: { plan: "monthly", status: "active", expiresAt: new Date(Date.now() + 5 * 86400e3).toISOString() }, resellerCredits: null, roles: {}, plans: [{ id: "monthly", name: "Mensal", priceCents: 2500, regularCents: 2500 }, { id: "quarterly", name: "Trimestral", priceCents: 5000, regularCents: 6500 }], promos: [{ title: "Natal: Trimestral R$ 50", until: "2026-12-16T03:00:00Z" }], pendingPix: null });
    if (b.action === "activation_access") return Response.json({ allowed: true, giftEligible: true });
    if (b.action === "activation_create") return Response.json({ status: 201, order: { orderId: "11111111-2222-4333-8444-555555555555", amountCents: b.expectedCents, status: b.method === "wallet" ? "paid_pending_activation" : "awaiting_payment", pix: b.method === "pix" ? "00020126PIXCODE".padEnd(60, "0") : undefined } });
    if (b.action === "renew_pix") return Response.json({ type: "pix", code: "00020126RENEW".padEnd(60, "0"), amountCents: 5000, discountCents: 0, planName: "Trimestral", expiresAt: new Date(Date.now() + 1800e3).toISOString() });
    if (b.action === "wallet_topup") return Response.json({ status: 201, data: { id: "22222222-2222-4333-8444-555555555555", pix: "00020126TOPUP".padEnd(60, "0"), status: "awaiting_payment" } });
    if (b.action === "dns") return Response.json({ servers: [{ name: "Aura", host: "aura.tv", status: "online", latencyMs: 120, lastCheckedAt: new Date().toISOString(), stale: false }, { name: "Pulse", host: "p.tv", status: "offline", latencyMs: null, lastCheckedAt: new Date().toISOString(), stale: false }] });
  }
  throw new Error("unexpected fetch " + url);
};
const tg = [];
const env = { WA_DB: d1(wa), APP_DB: d1(app), ASAAS_DB: d1(asaas), WHAPI_TOKEN: "t", AI: { run: async () => ({ response: '{"intent":"faq","app":null}' }) } };
const deps = { sign: async () => "00", notifyAdmin: async (k, b) => tg.push(b) };
const ctx = { waitUntil: (p) => pending.push(p) };
let pending = [];
async function say(text) {
  const id = "MSG" + (++n) + "abcdef";
  msgs[id] = { id, from_me: false, type: "text", chat_id: "558598545009@s.whatsapp.net", timestamp: Math.floor(Date.now() / 1000), text: { body: text }, from: "558598545009", from_name: "Victor" };
  const before = sent.length;
  await A.handleWebhook(new Request("https://x/v1/whapi/webhook", { method: "POST", body: JSON.stringify({ messages: [msgs[id]] }) }), env, ctx, deps);
  await Promise.all(pending); pending = [];
  console.log("\n👤 " + text); for (const s of sent.slice(before)) console.log("🤖 " + s.replace(/\n/g, "\n   ").slice(0, 600));
}
for (const t of process.argv.slice(2).join(" ").split("|")) await say(t.trim());
console.log("\nSITE CALLS:", JSON.stringify(siteCalls.filter(c => !["account","activation_access"].includes(c.action))));
console.log("SETTINGS:", JSON.stringify(wa.prepare("SELECT phone,enabled FROM wa_settings").all()));
console.log("EVENTS:", JSON.stringify(wa.prepare("SELECT kind,detail FROM wa_ai_events").all()));
if (tg.length) console.log("ADMIN NOTICE:\n" + tg.join("\n---\n"));
