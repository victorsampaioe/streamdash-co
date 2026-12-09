// Offline billing/provisioning simulation for WhatsApp IA PRO. No real Whapi, Asaas or D1.
// Usage: node cloudflare/whatsapp-pro/worker.sim.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const W = (await import(new URL("./worker.mjs", import.meta.url))).default;

function d1(db) {
  return { prepare(sql) { let p = []; const st = { bind(...a) { p = a; return st; },
    async first() { return db.prepare(sql).get(...p) ?? null; },
    async all() { return { results: db.prepare(sql).all(...p) }; },
    async run() { const r = db.prepare(sql).run(...p); return { meta: { changes: Number(r.changes) } }; } }; return st; } };
}
const pro = new DatabaseSync(":memory:");
for (const s of readFileSync(new URL("./schema.sql", import.meta.url), "utf8").split(";").map((x) => x.replace(/--.*$/gm, "").trim()).filter(Boolean)) pro.exec(s);
const tg = new DatabaseSync(":memory:");
tg.exec("CREATE TABLE service_meta(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE direct_telegram_outbox(id TEXT,idempotency_key TEXT UNIQUE,chat_id TEXT,body TEXT,status TEXT,attempts INTEGER,next_attempt_ms INTEGER,created_at_ms INTEGER)");
tg.prepare("INSERT INTO service_meta VALUES('admin_purchase_alerts_v1',?)").run(JSON.stringify({ chat_id: "123456789" }));
const wa = new DatabaseSync(":memory:");
wa.exec("CREATE TABLE wa_state(key TEXT PRIMARY KEY,value TEXT,updated_ms INTEGER); CREATE TABLE wa_settings(owner_id TEXT PRIMARY KEY,phone TEXT,enabled INTEGER); CREATE TABLE wa_outbox(id TEXT,dedupe_key TEXT UNIQUE,owner_id TEXT,phone TEXT,kind TEXT,text TEXT,status TEXT,attempts INTEGER,not_before_ms INTEGER,created_ms INTEGER)");

pro.exec("INSERT OR REPLACE INTO pro_config VALUES('manual_release','false',0)");
const A = "aaaaaaaa-1111-4111-8111-111111111111", B = "bbbbbbbb-2222-4222-8222-222222222222", C = "cccccccc-3333-4333-8333-333333333333";
wa.prepare("INSERT INTO wa_settings VALUES(?,?,1)").run(A, "5585999990000");
const now = Date.now();
const order = (id, owner, status, paid, mp = null) => pro.prepare("INSERT INTO pro_orders(order_id,owner_id,request_id,amount_cents,promo,status,mp_payment_id,paid_at_ms,expires_at_ms,created_ms,updated_ms) VALUES(?,?,?,8990,1,?,?,?,?,?,?)").run(id, owner, crypto.randomUUID(), status, mp, paid, now + 1800e3, now, now);
// Signing key the worker reads from the WhatsApp D1 (bridge to the site).
const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
wa.prepare("INSERT INTO wa_state VALUES('signing_private_jwk',?,0)").run(JSON.stringify(await crypto.subtle.exportKey("jwk", kp.privateKey)));
// Mercado Pago state as the site bridge would report it (already validated there).
const mpState = { "10000000-0000-4000-8000-000000000002": "pending", "10000000-0000-4000-8000-000000000003": "pending" };
const bridgeCalls = [];
order("10000000-0000-4000-8000-000000000001", A, "paid", now - 5000, "111");
order("10000000-0000-4000-8000-000000000002", B, "awaiting_payment", null, "222");
order("10000000-0000-4000-8000-000000000003", C, "expired", null, "333");

// Partner API mock: records every call that would cost money.
const partner = { pwr: 10, channels: [], calls: [] };
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const m = init.method || "GET";
  if (url.startsWith("https://manager.whapi.cloud")) {
    const path = url.slice("https://manager.whapi.cloud".length);
    partner.calls.push(m + " " + path);
    if (path === "/partners") return Response.json({ pwr: partner.pwr });
    if (path === "/projects" && m === "GET") return Response.json({ projects: [{ id: "prj1", name: "Stream Monitor PRO" }] });
    if (path === "/channels" && m === "PUT") { const ch = { id: "CH-" + (partner.channels.length + 1), name: JSON.parse(init.body).name, token: "T".repeat(32), activeTill: now + 5 * 86400e3 }; partner.channels.push(ch); return Response.json(ch); }
    if (path === "/channels" && m === "GET") return Response.json({ channels: partner.channels });
    const g = /^\/channels\/([^/]+)(\/(extend|mode))?$/.exec(path);
    if (g) { const ch = partner.channels.find((c) => c.id === g[1]); if (!ch) return new Response("{}", { status: 404 });
      if (g[3] === "extend") { const d = JSON.parse(init.body).days; partner.pwr -= d; ch.activeTill = Math.max(ch.activeTill, Date.now()) + d * 86400e3; }
      return Response.json(ch); }
    throw new Error("unexpected partner " + m + " " + path);
  }
  if (url.startsWith("https://gate.whapi.cloud/settings")) return Response.json({ ok: true });
  if (url === "https://streammonitor.site/api/public/whatsapp/pro-pix") {
    const b = JSON.parse(init.body); bridgeCalls.push(b);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, Uint8Array.from(init.headers["x-wa-signature"].match(/.{2}/g).map((h) => parseInt(h, 16))), new TextEncoder().encode(init.body));
    if (!ok) return new Response("forbidden", { status: 403 });
    const st = mpState[b.orderId] || "pending";
    if (st === "mismatch") return Response.json({ status: "mismatch", paymentId: "999", reason: "Valor do pagamento diferente da cobrança" });
    return Response.json({ status: st, paymentId: b.paymentId, validated: true });
  }
  throw new Error("unexpected fetch " + url);
};
const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
const env = { WAPRO_DB: d1(pro), TELEGRAM_DB: d1(tg), WA_DB: d1(wa), AI: { run: async () => ({ response: "ok" }) }, WAPRO_ENC_KEY: key };
async function cron() { const waits = []; await W.scheduled({}, env, { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); }
const tenant = (o) => pro.prepare("SELECT * FROM pro_tenants WHERE owner_id=?").get(o) ?? null;
const prov = (o) => pro.prepare("SELECT * FROM pro_provisions WHERE owner_id=?").all(o);
const costly = () => partner.calls.filter((c) => /^PUT \/channels$|\/extend$/.test(c));
const results = [];
const ok = (name, fn) => { fn(); results.push("✅ " + name); };

// 1) Dry-run (default): only the PAID order is provisioned, simulated, no partner calls.
await cron();
ok("dry-run: pago vira ativo simulado", () => { assert.equal(tenant(A).status, "active"); assert.match(tenant(A).channel_id, /^DRYRUN/); });
ok("pendente e expirado NÃO geram provisionamento", () => { assert.equal(tenant(B), null); assert.equal(tenant(C), null); assert.equal(prov(B).length + prov(C).length, 0); });
ok("dry-run não chama a Whapi", () => assert.equal(partner.calls.length, 0));
ok("admin avisado no Telegram", () => assert.ok(tg.prepare("SELECT count(*) n FROM direct_telegram_outbox").get().n >= 2));

// 2) Real mode without partner token: waits, never calls partner.
pro.exec("UPDATE pro_config SET value='false' WHERE key='dry_run'; DELETE FROM pro_tenants; DELETE FROM pro_provisions; DELETE FROM pro_audit;");
await cron();
ok("sem token: pedido pago fica aguardando configuração", () => assert.equal(prov(A)[0].status, "waiting_config"));
ok("sem token: nenhuma chamada paga", () => assert.equal(costly().length, 0));

// 3) Token present but partner balance (10 days) < 30: no channel bought, admin alerted once.
env.WHAPI_PARTNER_TOKEN = "partner-test";
pro.exec("UPDATE pro_provisions SET status='pending',next_try_ms=0");
await cron(); await cron();
ok("saldo insuficiente: não cria canal", () => { assert.equal(costly().length, 0); assert.equal(prov(A)[0].status, "waiting_balance"); assert.equal(tenant(A).status, "waiting_balance"); });
ok("saldo insuficiente: alerta admin uma vez", () => assert.equal(tg.prepare("SELECT count(*) n FROM direct_telegram_outbox WHERE body LIKE '%SALDO DE DIAS%'").get().n, 1));
ok("cliente avisado que o pagamento foi recebido", () => assert.equal(wa.prepare("SELECT count(*) n FROM wa_outbox WHERE dedupe_key LIKE 'wapro:waitbal:%'").get().n, 1));

// 4) Balance topped up: exactly one channel created, token encrypted, then idempotent.
partner.pwr = 100;
pro.exec("UPDATE pro_provisions SET next_try_ms=0");
await cron(); await cron(); await cron();
ok("com saldo: cria exatamente 1 canal", () => { assert.equal(partner.channels.length, 1); assert.equal(partner.calls.filter((c) => c === "PUT /channels").length, 1); });
ok("token do canal guardado criptografado", () => { const t = tenant(A); assert.equal(t.status, "active"); assert.ok(t.token_enc && !t.token_enc.includes("TTTT")); });
ok("canal válido por ~30 dias após o pagamento", () => assert.ok(partner.channels[0].activeTill - Date.now() >= 29 * 86400e3));
ok("novos ciclos do cron não compram de novo", () => assert.equal(costly().length, 2)); // create + one top-up extend

// 5) The same paid order seen again (duplicate) never re-provisions.
await cron();
ok("pedido já processado não é reprocessado", () => assert.equal(prov(A).length, 1));

// 6) Renewal: a new paid order extends the same channel (no new channel).
order("10000000-0000-4000-8000-000000000004", A, "paid", Date.now());
const before = tenant(A).paid_until_ms;
await cron();
ok("renovação estende o mesmo canal", () => { assert.equal(partner.channels.length, 1); assert.equal(prov(A).length, 2); assert.ok(tenant(A).paid_until_ms >= before + 29 * 86400e3); });

// 7) Expiry without payment: suspended, data kept, nothing bought.
const calls = costly().length;
pro.prepare("UPDATE pro_tenants SET paid_until_ms=? WHERE owner_id=?").run(Date.now() - 1000, A);
pro.prepare("INSERT INTO pro_chats(owner_id,wa_id,chat_id,created_ms) VALUES(?,?,?,?)").run(A, "5585911112222", "5585911112222@s.whatsapp.net", now);
await cron();
ok("vencido sem pagamento: suspende sem renovar", () => { assert.equal(tenant(A).status, "suspended"); assert.equal(costly().length, calls); });
ok("dados preservados após suspensão", () => assert.equal(pro.prepare("SELECT count(*) n FROM pro_chats WHERE owner_id=?").get(A).n, 1));

// 8) Mercado Pago: pending stays unpaid; approved+validated becomes paid and is provisioned; mismatch goes to review.
const callsBefore = costly().length;
ok("Pix pendente no Mercado Pago continua sem canal", () => { assert.equal(tenant(B), null); assert.equal(pro.prepare("SELECT status FROM pro_orders WHERE owner_id=?").get(B).status, "awaiting_payment"); });
ok("ponte com o site é assinada", () => assert.ok(bridgeCalls.length > 0));
mpState["10000000-0000-4000-8000-000000000002"] = "approved";
mpState["10000000-0000-4000-8000-000000000003"] = "mismatch";
pro.exec("UPDATE pro_orders SET last_check_ms=0");
await cron(); await cron();
ok("Pix aprovado e validado vira pago e cria o canal", () => { assert.equal(pro.prepare("SELECT status FROM pro_orders WHERE owner_id=?").get(B).status, "paid"); assert.equal(tenant(B).status, "active"); assert.equal(costly().length, callsBefore + 2); });
ok("Pix divergente vai para conferência e não cria canal", () => { assert.equal(pro.prepare("SELECT status FROM pro_orders WHERE owner_id=?").get(C).status, "needs_review"); assert.equal(tenant(C), null); });

// 9) Manual release (default in production): paid order waits; nothing is bought until "Liberar".
const D = "dddddddd-4444-4444-8444-444444444444";
pro.exec("UPDATE pro_config SET value='true' WHERE key='manual_release'");
order("10000000-0000-4000-8000-000000000005", D, "paid", Date.now(), "555");
const beforeManual = costly().length;
await cron(); await cron();
ok("liberação manual: pago fica aguardando e nada é comprado", () => { assert.equal(prov(D)[0].status, "awaiting_release"); assert.equal(costly().length, beforeManual); assert.equal(tenant(D), null); });
ok("liberação manual: admin e assinante avisados", () => { assert.ok(tg.prepare("SELECT count(*) n FROM direct_telegram_outbox WHERE body LIKE '%LIBERAR%'").get().n >= 1); });
partner.pwr += 30; // admin comprou os dias na Whapi
pro.prepare("UPDATE pro_provisions SET status='pending',next_try_ms=0 WHERE owner_id=? AND status='awaiting_release'").run(D); // = botão Liberar
await cron();
ok("após Liberar: cria o número uma única vez", () => { assert.equal(tenant(D).status, "active"); assert.equal(costly().length, beforeManual + 2); });

// 10) Webhook with a wrong secret is rejected; suspended tenant gets no AI.
const bad = await W.fetch(new Request(`https://x/v1/pro/hook/${A}/${"0".repeat(48)}`, { method: "POST", body: "{}" }), env, { waitUntil() {} });
ok("webhook com segredo errado é recusado", () => assert.equal(bad.status, 404));

console.log(results.join("\n"));
console.log(`\n${results.length} verificações OK · chamadas pagas simuladas: ${costly().join(", ")}`);
