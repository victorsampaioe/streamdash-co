import { handleWebhook, handleAdminApi, sweepPixMessages, readActivationPhoto, activationPhotoAccess, dispatchAdminRenewal } from "./assistant.mjs";
import {STEPS,HOUR,conversionMessage,conversionDecision,challengeCode,challengeHash,signupWelcome,pixRecoveryMessage} from "./conversion.mjs";
/**
 * Stream Monitor — avisos pelo WhatsApp (Whapi.Cloud)
 *
 * - Clientes ativam o número no painel (opt-in explícito, por tipo de aviso).
 * - Eventos entram numa fila (D1) com chave única: nunca duplica.
 * - O envio é lento de propósito para não derrubar o número: limites
 *   globais e por número, intervalo aleatório entre mensagens e avisos do
 *   mesmo cliente agrupados numa única mensagem.
 * - Sem WHAPI_TOKEN configurado nada é enviado (a fila só acumula).
 * - Artes do dia: um navegador da Cloudflare abre /render/whatsapp-art com
 *   um token assinado e devolve a mesma arte do estúdio (JPEG), guardada no
 *   R2 até o envio.
 */
const AUTH_BASE = "https://yiwyfiaqehhmngqngxvx.supabase.co";
const SITE = "https://streammonitor.site";
const WHAPI = "https://gate.whapi.cloud";
const SPORTS = ["football", "basketball", "ufc"];
const THEMES = ["blue", "purple", "red", "cards-red", "cards-blue", "cards-purple", "dia-red", "dia-blue", "dia-purple", "gold-red", "gold-blue", "gold-purple"];
const ORIGINS = new Set(["https://streammonitor.site", "https://www.streammonitor.site"]);

export const LIMITS = {
  perMinute: 6,          // envios (mensagens) por minuto, no total
  perHour: 90,
  perDayDefault: 300,    // pode subir aos poucos via wa_state.daily_cap
  perPhoneHour: 12,
  perPhoneDay: 25,
  perPhoneGapMs: 5 * 60_000, // no mínimo 5 min entre duas mensagens ao mesmo número
  artGapMs: 5 * 60_000, // minimum gap for arts to the same number
  globalGapMs: 5 * 60_000, // minimum gap for all queued outbound attempts, across numbers
  gapJitter: 0.35,      // +0–35% aleatório em todo intervalo por número (não parece robô)
  artSpreadMin: 120,    // artes do dia: cada cliente começa num minuto diferente entre 7h e 9h
  recipientsPerRun: 1,
  minGapMs: 6000,        // intervalo aleatório entre duas mensagens
  maxGapMs: 10000,
  runBudgetMs: 48000,    // cada execução (1/min) para antes disso
  mergeMax: 6,           // avisos do mesmo cliente juntados numa mensagem
  staleAlertMs: 3 * 3600_000,
  ownerQueueMax: 40,
  testsPerDay: 3,
  artJobsPerRun: 3,
  artFromHour: 7,        // artes do dia: geradas a partir das 7h (Brasília)
  artUntilHour: 11,
  adminGapMs: 2 * 60_000, // número do admin: avisos de compra a cada 2 min (agrupados)
};
const ADMIN_OWNER = "admin";

const cors = (origin) => ({
  "access-control-allow-origin": ORIGINS.has(origin) ? origin : "https://streammonitor.site",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "authorization,content-type,x-sm-public-key,apikey",
  "access-control-max-age": "600",
  "cache-control": "no-store",
  vary: "Origin",
});
const respond = (body, status = 200, origin = "") =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors(origin) } });

/* ---------------- helpers ---------------- */
export function normalizePhone(value) {
  const d = String(value ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return "55" + d;
  if (d.length >= 12 && d.length <= 15) return d;
  return null;
}
const uuidOk = (s) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const bool = (v, d) => (typeof v === "boolean" ? (v ? 1 : 0) : d);
const esc = (s, n = 120) => String(s ?? "").replace(/[*_~`]/g, "").slice(0, n);
const brTime = (ms) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
const brDate = (ms) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(ms));
const brDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const brHour = (ms) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date(ms)));
const brMinute = (ms) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", minute: "2-digit" }).format(new Date(ms)));
function duration(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60), r = m % 60;
  return h + "h" + (r ? String(r).padStart(2, "0") : "");
}
/** Next moment inside 09:00–20:59 (Brasília) for non-urgent reminders. */
export function businessHours(ms) {
  const h = brHour(ms);
  if (h >= 9 && h < 21) return ms;
  const add = h < 9 ? (9 - h) : (24 - h + 9);
  return Math.floor(ms / 3600_000) * 3600_000 + add * 3600_000;
}

async function getState(db, key) {
  return (await db.prepare("SELECT value FROM wa_state WHERE key=?").bind(key).first())?.value ?? null;
}
async function setState(db, key, value) {
  await db.prepare("INSERT INTO wa_state(key,value,updated_ms) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_ms=excluded.updated_ms")
    .bind(key, String(value), Date.now()).run();
}

async function userFromRequest(request) {
  const bearer = request.headers.get("authorization") || "";
  const key = request.headers.get("x-sm-public-key") || request.headers.get("apikey") || "";
  if (!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(bearer) || !/^[A-Za-z0-9._-]{15,4096}$/.test(key)) return null;
  const res = await fetch(AUTH_BASE + "/auth/v1/user", {
    headers: { authorization: bearer, apikey: key }, signal: AbortSignal.timeout(7000),
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return uuidOk(data?.id) ? data.id : null;
}

export async function enqueue(db, { owner, phone, kind, text, key, notBefore }) {
  const now = Date.now();
  const queued = await db.prepare("SELECT COUNT(*) n FROM wa_outbox WHERE owner_id=? AND status='queued'").bind(owner).first();
  if ((queued?.n ?? 0) >= LIMITS.ownerQueueMax) return false;
  const r = await db.prepare(
    "INSERT OR IGNORE INTO wa_outbox(id,dedupe_key,owner_id,phone,kind,text,status,attempts,not_before_ms,created_ms) VALUES(?,?,?,?,?,?,'queued',0,?,?)"
  ).bind(crypto.randomUUID(), key, owner, phone, kind, text.slice(0, 3500), notBefore ?? now, now).run();
  return !!r.meta?.changes;
}

/* ---------------- messages ---------------- */
export const msg = {
  welcome: () =>
    "✅ *Avisos do Stream Monitor ativados!*\n\nEste número vai receber:\n• quedas e retornos dos seus servidores\n• lembretes da sua assinatura\n• o andamento das ativações de aplicativos\n\nSalve este número nos seus contatos para receber tudo certinho. 💙\n\n_Para parar de receber, responda *PARAR* a qualquer momento._",
  test: () => "🔔 *Teste do Stream Monitor*\n\nTudo certo! Os avisos do painel vão chegar neste número.",
  down: (i) => `🔴 *Servidor fora do ar*\n\n*${esc(i.server_name)}* (${esc(i.host)})\nParou de responder às ${brTime(i.startedMs)}.\n\nVocê recebe outro aviso quando ele voltar.`,
  up: (i) => `🟢 *Servidor voltou*\n\n*${esc(i.server_name)}* (${esc(i.host)})\nNormalizou às ${brTime(i.endedMs)} — ficou fora por ${duration(i.endedMs - i.startedMs)}.`,
  sub: (days, expiresMs) => {
    const title = days > 1 ? `⏰ *Sua assinatura Stream Monitor vence em ${days} dias* (${brDate(expiresMs)}).`
      : days === 1 ? `⏰ *Sua assinatura Stream Monitor vence amanhã* (${brDate(expiresMs)}).`
      : days === 0 ? "⚠️ *Sua assinatura Stream Monitor vence hoje.*"
      : "🔕 *Sua assinatura Stream Monitor venceu.*";
    return title + "\n\n💠 *Renove aqui mesmo pelo WhatsApp!*\nResponda *RENOVAR* para escolher seu plano e receber o Pix copia e cola. Não precisa entrar no site.\n\n✅ Após o pagamento confirmado, a assinatura é renovada automaticamente.\n\n🌐 Se preferir, pague pelo site: " + SITE + "/app/subscription";
  },
  activation: (a) => {
    const id = String(a.mac ?? "");
    const label = id.includes("@") ? "Gmail" : "MAC";
    const head = `*${esc(a.app_name, 60)}*\n${label}: ${esc(id, 80)}`;
    if (a.status === "submitted") return `📲 *Ativação enviada*\n\n${head}\n\nO pedido foi enviado ao fornecedor. Avisamos aqui quando ativar.`;
    if (a.status === "activated") return `🎉 *Ativação confirmada!*\n\n✅ *${esc(a.app_name, 60)}* está ativo e pronto para usar.\n\n📱 ${label}: ${esc(id, 80)}${a.expires_at ? `\n📅 Válido até: ${esc(a.expires_at, 30)}` : ""}\n\n👉 Feche e abra o aplicativo de novo para carregar a ativação.\n\nObrigado por ativar com o *Stream Monitor*! 💙`;
    return `⚠️ *Problema na ativação*\n\n${head}\n\nO fornecedor não confirmou a ativação. Nossa equipe vai verificar — se precisar, fale com o suporte pelo painel.`;
  },
};

const money = (cents) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((Number(cents) || 0) / 100);
const brDateTime = (ms) => brDate(ms) + " às " + brTime(ms);
const PLAN_LABEL = { monthly: "Mensal", quarterly: "Trimestral", semiannual: "Semestral", annual: "Anual", yearly: "Anual" };
export const adminMsg = {
  payment: (p) => {
    const paidMs = Date.parse(p.paid_at), expMs = p.expires_at ? Date.parse(p.expires_at) : null;
    const plan = PLAN_LABEL[p.plan] || (String(p.plan || "").startsWith("credits_") ? "Créditos (" + esc(String(p.plan).slice(8), 10) + ")" : esc(p.plan || "Assinatura", 30));
    const who = esc(p.name || p.username || "Cliente", 60);
    return [
      p.renewal ? "🔁 *Renovação confirmada!*" : "🆕 *Novo assinante no painel!* 🎉",
      "",
      "👤 Cliente: *" + who + "*" + (p.username && p.username !== p.name ? " (" + esc(p.username, 40) + ")" : ""),
      ...(p.email ? ["📧 " + esc(p.email, 80)] : []),
      "💳 Plano: *" + plan + "*",
      "💵 Valor: *" + money(p.amount_cents) + "*",
      "🕘 Pago em: " + brDateTime(paidMs),
      ...(expMs ? ["📅 Assinatura válida até: " + brDate(expMs)] : []),
      "",
      p.renewal ? "✅ Pagamento aprovado — o cliente continua assinante." : "✅ Pagamento aprovado — assinatura do painel ativada.",
    ].join("\n");
  },
  // Telegram admin receipts from the purchases lane (plain text, first line is the title).
  purchase: (body) => {
    const lines = String(body ?? "").split("\n");
    return ("*" + lines[0].replace(/[*_~`]/g, "").trim() + "*\n" + lines.slice(1).join("\n")).slice(0, 3000);
  },
  enabled: () => "✅ *Avisos de admin ativados no WhatsApp!*\n\nSó este número recebe:\n• 🆕 novos assinantes do painel\n• 🔁 renovações de assinatura\n• 💰 compras pagas (ativações, ativação anual, TV+)\n• 💳 recargas na carteira\n• ⚠️ compras que precisam de conferência\n\nAvisos próximos chegam juntos numa mensagem, a cada 2 minutos no máximo.",
};

export function spotlightCaption(sp) {
  const when = sp.time ? ` · ${esc(sp.time, 10)}` : "";
  return `🔥 *Destaque da Rodada*\n\n⚽ *${esc(sp.title, 90)}*\n🏆 ${esc(sp.league, 90)}${when}\n\nArte individual pronta para o status ou para enviar aos clientes. 📲`;
}

const ART_LINES = [
  "Arte pronta com a sua marca: é só repassar aos seus clientes ou postar no status! 📲",
  "Sua arte do dia já está pronta, com a sua logo. Bom para o status e para os grupos! 📲",
  "Arte com a sua marca pronta para divulgar hoje. Boas vendas! 🚀",
  "Pronta para postar: arte do dia com a sua logo e o seu WhatsApp. 📲",
];
export function artCaption(sport, day, i, n) {
  const [y, m, d] = day.split("-");
  const head = sport === "football" ? "⚽ *Jogos de hoje*" : sport === "basketball" ? "🏀 *Basquete hoje*" : "🥊 *UFC — Agenda de sábado*";
  // Vary the wording so the same text is not sent to many numbers at once.
  const line = ART_LINES[Math.floor(Math.random() * ART_LINES.length)];
  const stop = i === 0 ? "\n\n_Não quer mais receber? Responda *PARAR*._" : "";
  return `${head} — ${d}/${m}${n > 1 ? ` (${i + 1}/${n})` : ""}\n\n${line}${stop}`;
}
/** Minutes after the art window opens when this owner's arts may start (spreads the morning sends). */
export function artStartOffset(owner) {
  let h = 0;
  for (const c of String(owner)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % LIMITS.artSpreadMin;
}

/* ---------------- signed feed from the site ---------------- */
async function signingKey(db) {
  const raw = await getState(db, "signing_private_jwk");
  if (!raw) return null;
  return crypto.subtle.importKey("jwk", JSON.parse(raw), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function artToken(env, payload) {
  const key = await signingKey(env.WA_DB);
  if (!key) throw new Error("no_signing_key");
  const b64 = btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return b64 + "." + hexOf(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(b64)));
}
async function signedFeed(env, payload, assistant=false) {
  const key = await signingKey(env.WA_DB);
  if (!key) throw new Error("no_signing_key");
  const body = JSON.stringify(payload);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(body)));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
  const endpoint=env.FEED_URL || SITE + "/api/public/whatsapp/feed";
  const res = await fetch(assistant?endpoint.replace(/\/feed$/, "/assistant"):endpoint, {
    method: "POST", headers: { "content-type": "application/json", "x-wa-signature": hex }, body,
    signal: AbortSignal.timeout(20000), cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (!res.ok) throw new Error("feed_http_" + res.status + " " + (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 90));
  return res.json();
}

/* ---------------- verified signup conversion ---------------- */
async function conversionAccount(env,owner){
 try{return await signedFeed(env,{ts:Date.now(),action:"account",owner},true);}catch{return null;}
}
async function syncConversion(env,owner){
 const a=await conversionAccount(env,owner),decision=conversionDecision(a),now=Date.now();
 if(decision==="retry")return decision;
 await env.WA_DB.prepare("UPDATE wa_conversion SET checked_ms=?,pix_ms=CASE WHEN ? THEN COALESCE(pix_ms,?) ELSE pix_ms END,paid_ms=CASE WHEN ? THEN COALESCE(paid_ms,?) ELSE paid_ms END WHERE owner_id=?").bind(now,a.pendingPix?1:0,now,decision==="paid"?1:0,now,owner).run();
 if(decision!=="eligible")await env.WA_DB.prepare("UPDATE wa_outbox SET status='skipped',last_error=? WHERE owner_id=? AND kind='conversion' AND status='queued'").bind(decision,owner).run();
 if(decision==="eligible"&&a.pendingPix){
  const lead=await env.WA_DB.prepare("SELECT phone,pix_ms FROM wa_conversion WHERE owner_id=? AND verified_ms IS NOT NULL AND reminders=1 AND paid_ms IS NULL").bind(owner).first();
  if(lead?.pix_ms&&now-lead.pix_ms<=24*HOUR){
   await enqueue(env.WA_DB,{owner,phone:lead.phone,kind:"conversion",key:"conversion:pix-recovery:"+owner,text:pixRecoveryMessage(),notBefore:businessHours(Math.max(now,lead.pix_ms+0.5*HOUR))});
  }
 }
 return decision;
}
async function syncConversionBatch(env){
 const rows=(await env.WA_DB.prepare("SELECT owner_id FROM wa_conversion WHERE verified_ms IS NOT NULL AND paid_ms IS NULL AND checked_ms<? ORDER BY checked_ms LIMIT 2").bind(Date.now()-15*60_000).all()).results||[];
 for(const row of rows)await syncConversion(env,row.owner_id);
}
async function conflictingPhone(db,owner,phone,wa){
 return db.prepare("SELECT 1 FROM wa_settings s LEFT JOIN wa_contacts c ON c.phone=s.phone WHERE s.owner_id<>? AND (s.phone=? OR s.phone=? OR c.wa_id=?) LIMIT 1").bind(owner,phone,wa,wa).first();
}
async function conversionApi(request,env,owner,origin){
 const db=env.WA_DB,now=Date.now(),prior=await db.prepare("SELECT * FROM wa_conversion WHERE owner_id=?").bind(owner).first();
 if(request.method==="GET")return respond({verified:!!prior?.verified_ms,pending:prior?.challenge_hash==="reply:v2"&&!prior.verified_ms&&prior.expires_ms>now,reminders:!!prior?.reminders,paid:!!prior?.paid_ms},200,origin);
 if(request.method!=="POST")return respond({error:"not_found"},404,origin);
 const input=await request.json().catch(()=>null);
 if(input?.action==="stop"){
  await db.batch([db.prepare("UPDATE wa_conversion SET reminders=0 WHERE owner_id=?").bind(owner),db.prepare("UPDATE wa_outbox SET status='skipped',last_error='opted_out' WHERE owner_id=? AND kind='conversion' AND status='queued'").bind(owner)]);
  return respond({ok:true},200,origin);
 }
 if(prior?.verified_ms)return respond({ok:true,verified:true},200,origin);
 if(conversionDecision(await conversionAccount(env,owner))!=="eligible")return respond({error:"Esta etapa é exclusiva para novos cadastros elegíveis. Consulte sua assinatura."},403,origin);
 if(input?.action==="request"){
  if(input.consent!==true||!env.WHAPI_TOKEN)return respond({error:"Autorize a mensagem de boas-vindas e tente novamente."},400,origin);
  const phone=normalizePhone(input.phone);
  if(!phone)return respond({error:"Informe um WhatsApp com DDD."},400,origin);
  if(prior?.challenge_hash==="reply:v2"&&prior.expires_ms>now)return respond({ok:true,pending:true},200,origin);
  if(prior&&now-prior.requested_ms<60_000)return respond({error:"Aguarde um minuto antes de tentar novamente."},429,origin);
  const n=await db.prepare("SELECT count(*) n FROM wa_outbox WHERE kind IN('conversion_verify','conversion_welcome') AND (phone=? OR owner_id=?) AND created_ms>?").bind(phone,owner,now-86400_000).first();
  if(Number(n?.n)>=3)return respond({error:"Limite de confirmação diário atingido."},429,origin);
  const wa=await resolveWaId(env,phone);
  if(typeof wa!=="string")return respond({error:"Não foi possível confirmar o número."},400,origin);
  if(await conflictingPhone(db,owner,phone,wa))return respond({error:"Este WhatsApp já está vinculado."},409,origin);
  await db.prepare("DELETE FROM wa_conversion WHERE wa_id=? AND owner_id<>? AND verified_ms IS NULL AND expires_ms<=?").bind(wa,owner,now).run();
  const held=await db.prepare("SELECT 1 FROM wa_conversion WHERE wa_id=? AND owner_id<>?").bind(wa,owner).first();
  if(held)return respond({error:"Este WhatsApp já possui um vínculo ou solicitação."},409,origin);
  // Immediate welcome; bind account only after an authenticated incoming reply.
  await db.prepare("INSERT INTO wa_conversion(owner_id,phone,wa_id,challenge_hash,expires_ms,attempts,requested_ms,reminders) VALUES(?,?,?,'reply:v2',?,0,?,?) ON CONFLICT(owner_id) DO UPDATE SET phone=excluded.phone,wa_id=excluded.wa_id,challenge_hash=excluded.challenge_hash,expires_ms=excluded.expires_ms,attempts=0,requested_ms=excluded.requested_ms,reminders=excluded.reminders WHERE verified_ms IS NULL").bind(owner,phone,wa,now+24*HOUR,now,input.reminders===true?1:0).run();
  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='replaced_code' WHERE owner_id=? AND kind='conversion_verify' AND status='queued'").bind(owner).run();
  const key="conversion:welcome:"+owner+":"+now;
  const body=signupWelcome;
  if(!await enqueue(db,{owner,phone,kind:"conversion_welcome",key,text:body,notBefore:now+60_000}))return respond({error:"Não foi possível registrar o envio. Tente novamente."},503,origin);
  let sent=false;
  const daily=Number(await getState(db,"daily_cap"))||LIMITS.perDayDefault;
  if((await getState(db,"sending_enabled"))!=="false"&&Number(await getState(db,"paused_until_ms"))<=now&&await countSent(db,now-86400_000)<daily){
   const claim=await db.prepare("UPDATE wa_outbox SET status='dead',last_error='immediate_send_started',attempts=attempts+1 WHERE dedupe_key=? AND status='queued'").bind(key).run();
   if(claim.meta?.changes){
    try{
     const result=await sendText(env,wa,body);
     if(result.ok){await db.prepare("UPDATE wa_outbox SET status='sent',sent_ms=?,provider_id=?,last_error=NULL WHERE dedupe_key=?").bind(Date.now(),result.id,key).run();sent=true;}
     else if(result.status===429||[401,402,403].includes(result.status)){
      await setState(db,"paused_until_ms",Date.now()+(result.status===429?10:30)*60_000);
      await db.prepare("UPDATE wa_outbox SET status='queued',not_before_ms=?,last_error=? WHERE dedupe_key=?").bind(Date.now()+30*60_000,"http_"+result.status,key).run();
     }else if(result.status===400||result.status===404)await db.prepare("UPDATE wa_outbox SET last_error=? WHERE dedupe_key=?").bind("http_"+result.status,key).run();
    }catch{/* unknown delivery: do not resend automatically */}
   }
  }
  return respond({ok:true,pending:true,sent},200,origin);
 }
 if(input?.action==="verify"){
  const code=String(input.code||"");
  if(!prior||prior.expires_ms<=now||prior.attempts>=5||!/^\d{6}$/.test(code))return respond({error:"Código inválido ou expirado."},400,origin);
  const hash=await challengeHash(owner,code);
  if(hash!==prior.challenge_hash){await db.prepare("UPDATE wa_conversion SET attempts=attempts+1 WHERE owner_id=? AND verified_ms IS NULL").bind(owner).run();return respond({error:"Código incorreto."},400,origin);}
  if(await conflictingPhone(db,owner,prior.phone,prior.wa_id))return respond({error:"Este WhatsApp já está vinculado."},409,origin);
  await db.batch([
   db.prepare("UPDATE wa_conversion SET verified_ms=?,challenge_hash=NULL,checked_ms=? WHERE owner_id=? AND verified_ms IS NULL AND challenge_hash=? AND expires_ms>? AND attempts<5").bind(now,now,owner,hash,now),
   db.prepare("INSERT INTO wa_settings(owner_id,phone,enabled,alerts,reminders,activations,art_football,art_basketball,art_ufc,art_theme,created_ms,updated_ms) SELECT owner_id,phone,1,1,1,1,1,0,0,'purple',?,? FROM wa_conversion WHERE owner_id=? AND verified_ms=? ON CONFLICT(owner_id) DO UPDATE SET phone=excluded.phone,enabled=1,updated_ms=excluded.updated_ms").bind(now,now,owner,now),
   db.prepare("UPDATE wa_outbox SET status='skipped',last_error='verified' WHERE owner_id=? AND kind='conversion_verify' AND status='queued'").bind(owner)
  ]);
  const v=await db.prepare("SELECT * FROM wa_conversion WHERE owner_id=? AND verified_ms IS NOT NULL").bind(owner).first();
  if(!v)return respond({error:"Não foi possível confirmar."},409,origin);
  for(let i=0;i<STEPS.length;i++){
   if(i>0&&!v.reminders)break;
   await enqueue(db,{owner,phone:v.phone,kind:"conversion",key:"conversion:v1:"+owner+":"+i,text:conversionMessage(i),notBefore:i===0?v.verified_ms:businessHours(v.verified_ms+STEPS[i]*HOUR)});
  }
  return respond({ok:true,verified:true},200,origin);
 }
 return respond({error:"invalid_action"},400,origin);
}
async function confirmConversionReply(env,waId){
 const db=env.WA_DB,now=Date.now();
 const lead=await db.prepare("SELECT * FROM wa_conversion WHERE wa_id=? AND verified_ms IS NULL AND challenge_hash='reply:v2' AND expires_ms>?").bind(waId,now).first();
 if(!lead)return null;
 if(conversionDecision(await conversionAccount(env,lead.owner_id))!=="eligible")return null;
 if(await conflictingPhone(db,lead.owner_id,lead.phone,waId))return null;
 const existing=await db.prepare("SELECT phone FROM wa_settings WHERE owner_id=?").bind(lead.owner_id).first();
 if(existing&&existing.phone!==lead.phone)return null;
 const result=await db.batch([
  db.prepare("UPDATE wa_conversion SET verified_ms=?,challenge_hash=NULL,checked_ms=? WHERE owner_id=? AND wa_id=? AND verified_ms IS NULL AND challenge_hash='reply:v2' AND expires_ms>?").bind(now,now,lead.owner_id,waId,now),
  db.prepare("INSERT INTO wa_settings(owner_id,phone,enabled,alerts,reminders,activations,art_football,art_basketball,art_ufc,art_theme,created_ms,updated_ms) SELECT owner_id,phone,1,1,1,1,1,0,0,'purple',?,? FROM wa_conversion WHERE owner_id=? AND verified_ms=? ON CONFLICT(owner_id) DO UPDATE SET enabled=1,updated_ms=excluded.updated_ms WHERE wa_settings.phone=excluded.phone").bind(now,now,lead.owner_id,now),
  db.prepare("UPDATE wa_outbox SET status='skipped',last_error='verified' WHERE owner_id=? AND kind IN('conversion_verify','conversion_welcome') AND status='queued'").bind(lead.owner_id)
 ]);
 if(!result[0]?.meta?.changes)return null;
 if(lead.reminders)for(let i=1;i<STEPS.length;i++)await enqueue(db,{owner:lead.owner_id,phone:lead.phone,kind:"conversion",key:"conversion:v1:"+lead.owner_id+":"+i,text:conversionMessage(i),notBefore:businessHours(Math.max(now,lead.requested_ms+STEPS[i]*HOUR))});
 return lead.owner_id;
}
async function conversionAdmin(db){
 const counts=await db.prepare("SELECT count(*) registered,coalesce(sum(verified_ms IS NOT NULL),0) verified,coalesce(sum(verified_ms IS NOT NULL AND reminders=1),0) optedIn,coalesce(sum(pix_ms IS NOT NULL),0) pix,coalesce(sum(paid_ms IS NOT NULL),0) paid FROM wa_conversion").first();
 const delivery=(await db.prepare("SELECT status,count(*) n FROM wa_outbox WHERE kind IN('conversion','conversion_welcome') GROUP BY status").all()).results||[];
 const recent=(await db.prepare("SELECT substr(owner_id,1,8) account,verified_ms,reminders,pix_ms,paid_ms FROM wa_conversion ORDER BY requested_ms DESC LIMIT 50").all()).results||[];
 return {counts,delivery,recent};
}
/* ---------------- collect events ---------------- */
async function collect(env) {
  const db = env.WA_DB, now = Date.now();
  const subs = (await db.prepare("SELECT owner_id,phone,alerts,reminders,activations,art_football,art_basketball,art_ufc,art_consent FROM wa_settings WHERE enabled=1").all()).results || [];
  const adminPhone = normalizePhone(await getState(db, "admin_phone"));
  const admin = adminPhone ? await collectAdminPurchases(env, adminPhone, now) : 0;
  if (!subs.length && !adminPhone) return { owners: 0 };
  const byOwner = new Map(subs.map((s) => [s.owner_id, s]));

  // 1) Server incidents + subscription reminders (from the site, signed).
  const alertOwners = subs.filter((s) => s.alerts).map((s) => s.owner_id);
  const reminderOwners = subs.filter((s) => s.reminders).map((s) => s.owner_id);
  // Banners only for owners who explicitly agreed to receive them (art_consent=1).
  const artOwners = subs.filter((s) => s.art_consent === 1 && (s.art_football || s.art_basketball || s.art_ufc)).map((s) => s.owner_id);
  let feedInfo = "skipped";
  if (alertOwners.length || reminderOwners.length || artOwners.length || adminPhone) {
    const cursor = Number(await getState(db, "feed_since_ms")) || now - 120_000;
    try {
      const feed = await signedFeed(env, { ts: now, since: new Date(cursor - 120_000).toISOString(), alertOwners, reminderOwners, artOwners, admin: !!adminPhone });
      if (adminPhone) {
        const adminSince = Number(await getState(db, "admin_since_ms")) || 0;
        for (const p of feed.adminPayments || []) {
          if (!uuidOk(p?.id) || !(Date.parse(p.paid_at) > adminSince)) continue;
          await enqueue(db, { owner: ADMIN_OWNER, phone: adminPhone, kind: "admin", key: `adm:pay:${p.id}`, text: adminMsg.payment(p) });
        }
        for (const w of feed.adminWallet || []) {
          if (typeof w?.key !== "string" || typeof w.text !== "string") continue;
          await enqueue(db, { owner: ADMIN_OWNER, phone: adminPhone, kind: "admin", key: `adm:${w.key.slice(0, 120)}`, text: w.text });
        }
      }
      if (Array.isArray(feed.activeArtOwners)) await setState(db, "art_active_owners", JSON.stringify(feed.activeArtOwners));
      for (const i of feed.incidents || []) {
        const s = byOwner.get(i.owner_id);
        if (!s?.alerts) continue;
        const startedMs = Date.parse(i.started_at), endedMs = i.ended_at ? Date.parse(i.ended_at) : null;
        const ev = { ...i, startedMs, endedMs };
        if (!endedMs && now - startedMs < LIMITS.staleAlertMs)
          await enqueue(db, { owner: i.owner_id, phone: s.phone, kind: "alert", key: `inc:${i.id}:down`, text: msg.down(ev) });
        if (endedMs && now - endedMs < LIMITS.staleAlertMs)
          await enqueue(db, { owner: i.owner_id, phone: s.phone, kind: "alert", key: `inc:${i.id}:up`, text: msg.up(ev) });
      }
      for (const e of feed.expiring || []) {
        const s = byOwner.get(e.owner_id);
        if (!s?.reminders || ![3, 1, 0, -1].includes(e.days)) continue;
        const expiresMs = Date.parse(e.expires_at);
        await enqueue(db, { owner: e.owner_id, phone: s.phone, kind: "reminder",
          key: `sub:${e.subscription_id}:${e.expires_at.slice(0, 10)}:${e.days}`,
          text: msg.sub(e.days, expiresMs), notBefore: businessHours(now) });
      }
      await setState(db, "feed_since_ms", Date.parse(feed.now) || now);
      feedInfo = `${(feed.incidents || []).length}i/${(feed.expiring || []).length}s`;
      await setState(db, "feed_error", "none");
    } catch (e) {
      feedInfo = "error";
      await setState(db, "feed_error", String(e?.message || e).slice(0, 120));
    }
  }

  // 2) App activations (Cloudflare D1, same account).
  let acts = 0;
  const actOwners = subs.filter((s) => s.activations).map((s) => s.owner_id);
  if (env.APP_DB && actOwners.length) {
    let cursor = Number(await getState(db, "act_since_ms"));
    if (!cursor) { cursor = now; await setState(db, "act_since_ms", now); }
    let maxSeen = cursor;
    for (let k = 0; k < actOwners.length; k += 90) {
      const chunk = actOwners.slice(k, k + 90);
      const rows = (await env.APP_DB.prepare(
        `SELECT request_id,owner_user_id,app_name,mac,status,updated_at_ms,expires_at FROM activation_requests WHERE updated_at_ms>? AND owner_user_id IN (${chunk.map(() => "?").join(",")}) ORDER BY updated_at_ms LIMIT 200`
      ).bind(cursor, ...chunk).all()).results || [];
      for (const a of rows) {
        maxSeen = Math.max(maxSeen, Number(a.updated_at_ms) || 0);
        const status = a.status === "submitted" || a.status === "activated" ? a.status
          : ["incorrect", "needs_review", "failed"].includes(a.status) ? "problem" : null;
        if (!status) continue;
        const s = byOwner.get(a.owner_user_id);
        if (await enqueue(db, { owner: a.owner_user_id, phone: s.phone, kind: "activation",
          key: `act:${a.request_id}:${status}`, text: msg.activation({ ...a, status: status === "problem" ? "problem" : status }) })) acts++;
      }
    }
    if (maxSeen > cursor) await setState(db, "act_since_ms", maxSeen);
  }
  return { owners: subs.length, feed: feedInfo, acts, admin };
}

/** Purchases lane (Cloudflare D1): the same receipts the admin gets on Telegram. */
async function collectAdminPurchases(env, phone, now) {
  if (!env.TELEGRAM_DB) return 0;
  const db = env.WA_DB;
  let cursor = Number(await getState(db, "admin_tg_since_ms"));
  if (!cursor) { cursor = Number(await getState(db, "admin_since_ms")) || now; await setState(db, "admin_tg_since_ms", cursor); }
  const rows = (await env.TELEGRAM_DB.prepare(
    "SELECT idempotency_key k,body,created_at_ms t FROM direct_telegram_outbox WHERE idempotency_key LIKE 'admin-pilot-purchase-v1:%' AND created_at_ms>? ORDER BY created_at_ms LIMIT 50"
  ).bind(cursor).all()).results || [];
  let n = 0, max = cursor;
  for (const r of rows) {
    max = Math.max(max, Number(r.t) || 0);
    if (await enqueue(db, { owner: ADMIN_OWNER, phone, kind: "admin", key: "adm:" + String(r.k).slice(0, 150), text: adminMsg.purchase(r.body) })) n++;
  }
  if (max > cursor) await setState(db, "admin_tg_since_ms", max);
  return n;
}

/* ---------------- dispatch with limits ---------------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function countSent(db, sinceMs, phone) {
  const q = phone
    ? db.prepare("SELECT COUNT(*) n FROM wa_outbox WHERE phone=? AND status='sent' AND sent_ms>?").bind(phone, sinceMs)
    : db.prepare("SELECT COUNT(*) n FROM wa_outbox WHERE status='sent' AND sent_ms>?").bind(sinceMs);
  return (await q.first())?.n ?? 0;
}
export function mergeTexts(rows) {
  if (rows.length === 1) return rows[0].text;
  return `📬 *Stream Monitor — ${rows.length} avisos*\n\n` + rows.map((r) => r.text).join("\n\n— — —\n\n");
}

/**
 * WhatsApp ID of a phone number. Older Brazilian numbers are registered
 * without the extra 9 (5585991675044 -> 558591675044); sending to the typed
 * number leaves the message "pending" forever. Cached for 7 days.
 */
async function resolveWaId(env, phone) {
  const db = env.WA_DB;
  const row = await db.prepare("SELECT wa_id,status,checked_ms FROM wa_contacts WHERE phone=?").bind(phone).first();
  if (row && Date.now() - row.checked_ms < 7 * 86400_000) return row.status === "valid" ? row.wa_id : null;
  let data = null;
  try {
    const res = await fetch(WHAPI + "/contacts", {
      method: "POST",
      headers: { authorization: "Bearer " + env.WHAPI_TOKEN, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ blocking: "wait", force_check: false, contacts: [phone] }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return { retry: true };
    data = await res.json().catch(() => null);
  } catch { return { retry: true }; }
  const c = data?.contacts?.[0];
  const status = c?.status === "valid" ? "valid" : "invalid";
  const waId = status === "valid" ? String(c.wa_id || phone).replace(/@.*$/, "") : null;
  await db.prepare("INSERT INTO wa_contacts(phone,wa_id,status,checked_ms) VALUES(?,?,?,?) ON CONFLICT(phone) DO UPDATE SET wa_id=excluded.wa_id,status=excluded.status,checked_ms=excluded.checked_ms")
    .bind(phone, waId, status, Date.now()).run();
  return waId;
}

async function sendText(env, phone, body) {
  const res = await fetch(WHAPI + "/messages/text", {
    method: "POST",
    headers: { authorization: "Bearer " + env.WHAPI_TOKEN, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ to: phone, body, typing_time: 2, no_link_preview: true }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok && data?.sent !== false, id: data?.message?.id || data?.id || null };
}

function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function sendImage(env, to, key, caption) {
  const obj = await env.WA_MEDIA?.get(key);
  if (!obj) return { status: 404, ok: false };
  const bytes = new Uint8Array(await obj.arrayBuffer());
  const res = await fetch(WHAPI + "/messages/image", {
    method: "POST",
    headers: { authorization: "Bearer " + env.WHAPI_TOKEN, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ to, media: "data:image/jpeg;base64," + toBase64(bytes), mime_type: "image/jpeg", caption }),
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok && data?.sent !== false, id: data?.message?.id || data?.id || null };
}

async function dispatch(env) {
  const db = env.WA_DB, now = Date.now();
  if (!env.WHAPI_TOKEN) return { sent: 0, reason: "no_token" };
  if ((await getState(db, "sending_enabled")) === "false") return { sent: 0, reason: "disabled" };
  if (Number(await getState(db, "paused_until_ms")) > now) return { sent: 0, reason: "paused" };

  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='stale' WHERE status='queued' AND kind='alert' AND created_ms<?")
    .bind(now - LIMITS.staleAlertMs).run();
  // Owners that switched off (or changed number) never receive queued items.
  await db.prepare(
    "UPDATE wa_outbox SET status='skipped',last_error='opted_out' WHERE status='queued' AND kind NOT IN('test','admin','conversion_verify','conversion_welcome') AND NOT EXISTS(" +
    "SELECT 1 FROM wa_settings s WHERE s.owner_id=wa_outbox.owner_id AND s.enabled=1 AND s.phone=wa_outbox.phone)"
  ).run();

  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='expired_code' WHERE status='queued' AND kind='conversion_verify' AND NOT EXISTS(SELECT 1 FROM wa_conversion c WHERE c.owner_id=wa_outbox.owner_id AND c.phone=wa_outbox.phone AND c.verified_ms IS NULL AND c.expires_ms>?)").bind(now).run();
  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='stale_conversion' WHERE kind='conversion' AND status='queued' AND (not_before_ms<? OR NOT EXISTS(SELECT 1 FROM wa_conversion c WHERE c.owner_id=wa_outbox.owner_id AND c.verified_ms IS NOT NULL AND c.paid_ms IS NULL AND c.phone=wa_outbox.phone AND (c.reminders=1 OR wa_outbox.dedupe_key LIKE '%:0')))").bind(now-24*HOUR).run();
  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='welcome_expired' WHERE status='queued' AND kind='conversion_welcome' AND NOT EXISTS(SELECT 1 FROM wa_conversion c WHERE c.owner_id=wa_outbox.owner_id AND c.phone=wa_outbox.phone AND c.verified_ms IS NULL AND c.challenge_hash='reply:v2' AND c.expires_ms>?)").bind(now).run();
  // Respect sport opt-out and never send the UFC card after Saturday.
  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='ufc_opted_out_or_expired' WHERE status='queued' AND kind='art' AND dedupe_key LIKE 'art:%:ufc:%' AND (substr(dedupe_key,instr(dedupe_key,':ufc:')+5,10)<? OR NOT EXISTS(SELECT 1 FROM wa_settings s WHERE s.owner_id=wa_outbox.owner_id AND s.enabled=1 AND s.art_ufc=1))").bind(brDay(now)).run();

  // Automatic banners only for customers who agreed in the panel (tests the customer asked for are kept).
  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='art_no_consent' WHERE status='queued' AND kind='art' AND dedupe_key NOT LIKE '%:t%' AND NOT EXISTS(SELECT 1 FROM wa_settings s WHERE s.owner_id=wa_outbox.owner_id AND s.art_consent=1)").run();

  // Admin receipts only go to the current admin number.
  await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='admin_changed' WHERE status='queued' AND kind='admin' AND phone IS NOT (SELECT value FROM wa_state WHERE key='admin_phone')").run();

  // Only one dispatcher at a time (the cron fires every minute).
  await db.prepare("INSERT OR IGNORE INTO wa_state(key,value,updated_ms) VALUES('dispatch_lock','0',?)").bind(now).run();
  const lock = await db.prepare("UPDATE wa_state SET value=?,updated_ms=? WHERE key='dispatch_lock' AND CAST(value AS INTEGER)<?")
    .bind(String(now + 58_000), now, now).run();
  if (!lock.meta?.changes) return { sent: 0, reason: "locked" };
  try { return await dispatchLocked(env, now); }
  finally { await db.prepare("UPDATE wa_state SET value='0',updated_ms=? WHERE key='dispatch_lock'").bind(Date.now()).run(); }
}

async function dispatchLocked(env, now) {
  const db = env.WA_DB;
  const lastGlobalSent = Number((await db.prepare("SELECT MAX(sent_ms) t FROM wa_outbox WHERE status='sent'").first())?.t || 0);
  const lastGlobalAttempt = Number(await getState(db, "last_global_attempt_ms")) || 0;
  if (now - Math.max(lastGlobalSent, lastGlobalAttempt) < LIMITS.globalGapMs) return { sent: 0, reason: "global_gap" };
  const dayCap = Number(await getState(db, "daily_cap")) || LIMITS.perDayDefault;
  let budget = Math.min(
    LIMITS.recipientsPerRun,
    LIMITS.perMinute - await countSent(db, now - 60_000),
    LIMITS.perHour - await countSent(db, now - 3600_000),
    dayCap - await countSent(db, now - 86400_000),
  );
  if (budget <= 0) return { sent: 0, reason: "rate_limit" };

  const phones = (await db.prepare(
    "SELECT phone,MIN(created_ms) first FROM wa_outbox WHERE status='queued' AND not_before_ms<=? GROUP BY phone ORDER BY first LIMIT 20"
  ).bind(now).all()).results || [];
  let sent = 0;
  const adminPhone = normalizePhone(await getState(db, "admin_phone"));
  for (const { phone } of phones) {
    if (budget <= 0 || Date.now() - now > LIMITS.runBudgetMs - LIMITS.maxGapMs) break;
    const isAdmin = phone === adminPhone;
    const next = await db.prepare("SELECT media_key FROM wa_outbox WHERE phone=? AND status='queued' ORDER BY not_before_ms,created_ms LIMIT 1").bind(phone).first();
    const baseGap = isAdmin ? LIMITS.adminGapMs : next?.media_key ? LIMITS.artGapMs : LIMITS.perPhoneGapMs;
    const gapMs = Math.round(baseGap * (1 + Math.random() * LIMITS.gapJitter));
    if (!isAdmin && (await countSent(db, now - 3600_000, phone) >= LIMITS.perPhoneHour ||
        await countSent(db, now - 86400_000, phone) >= LIMITS.perPhoneDay)) {
      await db.prepare("UPDATE wa_outbox SET not_before_ms=? WHERE phone=? AND status='queued'").bind(now + 30 * 60_000, phone).run();
      continue;
    }
    const last = (await db.prepare("SELECT MAX(sent_ms) t FROM wa_outbox WHERE phone=? AND status='sent'").bind(phone).first())?.t;
    if (last && Date.now() - last < gapMs) {
      await db.prepare("UPDATE wa_outbox SET not_before_ms=? WHERE phone=? AND status='queued' AND not_before_ms<?").bind(last + gapMs, phone, last + gapMs).run();
      continue;
    }
    let rows = (await db.prepare(
      "SELECT id,text,attempts,media_key,kind,owner_id,dedupe_key FROM wa_outbox WHERE phone=? AND status='queued' AND not_before_ms<=? ORDER BY created_ms LIMIT ?"
    ).bind(phone, Date.now(), LIMITS.mergeMax).all()).results || [];
    if (!rows.length) continue;
    if(["conversion","conversion_verify","conversion_welcome"].includes(rows[0].kind))rows=[rows[0]];
    else rows=rows.filter(x=>!["conversion","conversion_verify","conversion_welcome"].includes(x.kind));
    if(rows[0].kind==="conversion_welcome"&&await syncConversion(env,rows[0].owner_id)!=="eligible")continue;
    if(rows[0].kind==="conversion"){
      if(await syncConversion(env,rows[0].owner_id)!=="eligible")continue;
      if(rows[0].dedupe_key.startsWith("conversion:pix-recovery:")){
       const acc=await conversionAccount(env,rows[0].owner_id);
       if(conversionDecision(acc)==="retry")continue;
       if(conversionDecision(acc)!=="eligible"){await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='no_longer_eligible' WHERE id=?").bind(rows[0].id).run();continue;}
      }
      if(!rows[0].dedupe_key.endsWith(":0")){
        if(brHour(Date.now())<9||brHour(Date.now())>=21){await db.prepare("UPDATE wa_outbox SET not_before_ms=? WHERE id=?").bind(businessHours(Date.now()),rows[0].id).run();continue;}
        const newest=await db.prepare("SELECT id FROM wa_outbox WHERE owner_id=? AND kind='conversion' AND status='queued' AND not_before_ms<=? ORDER BY CASE WHEN dedupe_key LIKE 'conversion:pix-recovery:%' THEN 0 ELSE 1 END,not_before_ms DESC,dedupe_key DESC LIMIT 1").bind(rows[0].owner_id,Date.now()).first();
        if(newest&&newest.id!==rows[0].id){await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='superseded' WHERE id=?").bind(rows[0].id).run();continue;}
      }
    }
    if(rows.some(x=>["art","alert","activation"].includes(x.kind))){
      const lead=await db.prepare("SELECT owner_id FROM wa_conversion WHERE owner_id=? AND verified_ms IS NOT NULL").bind(rows[0].owner_id).first();
      if(lead){
        const acc=await conversionAccount(env,lead.owner_id);
        if(acc?.operationalAccess!==true){
          if(acc?.operationalAccess===false)await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='subscription_required' WHERE owner_id=? AND kind IN('art','alert','activation') AND status='queued'").bind(lead.owner_id).run();
          continue;
        }
      }
    }
    // An image always goes alone; texts after it wait for the next slot.
    rows = rows[0].media_key ? [rows[0]] : rows.filter((x) => !x.media_key);
    const to = await resolveWaId(env, phone);
    if (to && typeof to === "object") break; // contact check unavailable: try next minute
    if (!to) {
      await db.prepare(`UPDATE wa_outbox SET status='dead',last_error='not_on_whatsapp' WHERE id IN (${rows.map(() => "?").join(",")})`).bind(...rows.map((x) => x.id)).run();
      continue;
    }
    // Reserve the slot before calling the provider, including uncertain failures.
    await setState(db, "last_global_attempt_ms", Date.now());
    budget = 0;
    let r;
    try { r = rows[0].media_key ? await sendImage(env, to, rows[0].media_key, rows[0].text) : await sendText(env, to, mergeTexts(rows)); }
    catch (e) { r = { status: 0, ok: false }; }
    const ids = rows.map((x) => x.id);
    const marks = ids.map(() => "?").join(",");
    if (r.ok) {
      const t = Date.now();
      await db.batch([
        db.prepare("UPDATE wa_outbox SET status='sent',sent_ms=?,provider_id=?,attempts=attempts+1 WHERE id=?").bind(t, r.id, ids[0]),
        ...(ids.length > 1 ? [db.prepare(`UPDATE wa_outbox SET status='merged',sent_ms=?,provider_id=? WHERE id IN (${ids.slice(1).map(() => "?").join(",")})`).bind(t, r.id, ...ids.slice(1))] : []),
      ]);
      if (rows[0].media_key) await env.WA_MEDIA?.delete(rows[0].media_key).catch(() => {});
      sent++; budget--;
      continue;
    }
    if (r.status === 429) { await setState(db, "paused_until_ms", Date.now() + 10 * 60_000); await setState(db, "last_error", "429"); break; }
    if ([401, 402, 403].includes(r.status)) { await setState(db, "paused_until_ms", Date.now() + 30 * 60_000); await setState(db, "last_error", "channel_" + r.status); break; }
    if (r.status === 400 || r.status === 404) {
      await db.prepare(`UPDATE wa_outbox SET status='dead',last_error=? WHERE id IN (${marks})`).bind("http_" + r.status, ...ids).run();
      continue;
    }
    const attempts = Math.max(...rows.map((x) => x.attempts)) + 1;
    await db.prepare(`UPDATE wa_outbox SET attempts=attempts+1,last_error=?,status=CASE WHEN attempts+1>=5 THEN 'dead' ELSE 'queued' END,not_before_ms=? WHERE id IN (${marks})`)
      .bind("http_" + r.status, Date.now() + 2 ** attempts * 60_000, ...ids).run();
  }
  return { sent };
}

/* ---------------- daily arts (Cloudflare Browser Rendering, raw CDP) ---------------- */
async function browserSession(env) {
  const acq = await env.BROWSER.fetch("https://fake.host/v1/devtools/browser?keep_alive=180000", { method: "POST" });
  const text = await acq.text();
  if (acq.status !== 200) throw new Error("browser_acquire_" + acq.status + " " + text.slice(0, 80));
  const { sessionId } = JSON.parse(text);
  const res = await env.BROWSER.fetch(`https://fake.host/v1/devtools/browser/${sessionId}`, { headers: { Upgrade: "websocket" } });
  const ws = res.webSocket;
  if (!ws) throw new Error("browser_ws_" + res.status);
  ws.accept();
  let seq = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    let m;
    try { m = JSON.parse(typeof ev.data === "string" ? ev.data : new TextDecoder().decode(ev.data)); } catch { return; }
    const p = m.id && pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message || "cdp_error")) : p.resolve(m.result);
  });
  ws.addEventListener("close", () => { for (const p of pending.values()) p.reject(new Error("browser_closed")); pending.clear(); });
  const send = (method, params = {}, session) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }));
    setTimeout(() => { if (pending.delete(id)) reject(new Error("cdp_timeout " + method)); }, 90_000);
  });
  return { send, close: async () => { await send("Browser.close").catch(() => {}); try { ws.close(); } catch {} } };
}

async function renderArt(cdp, url) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  try {
    await cdp.send("Page.navigate", { url }, sessionId);
    const started = Date.now();
    while (Date.now() - started < 150_000) {
      await sleep(3000);
      const r = await cdp.send("Runtime.evaluate", { returnByValue: true, expression:
        "window.__WA_ART?JSON.stringify({status:window.__WA_ART.status,n:(window.__WA_ART.images||[]).length,games:window.__WA_ART.games,message:window.__WA_ART.message,spots:(window.__WA_ART.spotlights||[]).map(x=>({title:x.title,league:x.league,time:x.time}))}):''" }, sessionId);
      const v = r?.result?.value;
      if (!v) continue;
      const meta = JSON.parse(v);
      if (meta.status !== "ok") return meta;
      const images = [];
      for (let i = 0; i < meta.n; i++) {
        const x = await cdp.send("Runtime.evaluate", { returnByValue: true, expression: `window.__WA_ART.images[${i}]` }, sessionId);
        images.push(x?.result?.value || "");
      }
      const spotlights = [];
      for (const [i, sp] of (meta.spots || []).slice(0, 6).entries()) {
        const x = await cdp.send("Runtime.evaluate", { returnByValue: true, expression: `window.__WA_ART.spotlights[${i}].image` }, sessionId);
        spotlights.push({ ...sp, image: x?.result?.value || "" });
      }
      return { ...meta, images, spotlights };
    }
    return { status: "error", message: "render_timeout" };
  } finally {
    await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
  }
}

function dataUrlBytes(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) return null;
  const bin = atob(m[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Create today's jobs (07h–11h) for active subscribers that chose arts. */
function ufcEventDay(now) {
  const d = new Date(brDay(now) + "T12:00:00Z");
  const weekday = d.getUTCDay();
  if (!weekday) return null;
  d.setUTCDate(d.getUTCDate() + 6 - weekday);
  return d.toISOString().slice(0,10);
}
function ufcWeekStart(day) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate()-5);
  return d.toISOString().slice(0,10);
}
async function seedArtJobs(env, now) {
  const db = env.WA_DB, day = brDay(now), h = brHour(now);
  const eventDay = ufcEventDay(now);
  const dailyWindow = h >= LIMITS.artFromHour && h < LIMITS.artUntilHour;
  const ufcWindow = !!eventDay && h >= LIMITS.artFromHour && h < 21;
  if (!dailyWindow && !ufcWindow) return 0;
  const active = new Set(JSON.parse((await getState(db, "art_active_owners")) || "[]"));
  const rows = (await db.prepare("SELECT owner_id,art_football,art_basketball,art_ufc FROM wa_settings WHERE enabled=1 AND art_consent=1 AND (art_football=1 OR art_basketball=1 OR art_ufc=1)").all()).results || [];
  let n = 0;
  for (const r of rows) {
    if (!active.has(r.owner_id)) continue;
    for (const [sport, on] of [["football", r.art_football], ["basketball", r.art_basketball], ["ufc", r.art_ufc]]) {
      if (!on) continue;
      const weekly = sport === "ufc";
      if (weekly ? !ufcWindow : !dailyWindow || (h - LIMITS.artFromHour) * 60 + brMinute(now) < artStartOffset(r.owner_id)) continue;
      const jobDay = weekly ? eventDay : day;
      if (weekly) {
        const prior = await db.prepare("SELECT 1 FROM wa_outbox WHERE owner_id=? AND kind='art' AND dedupe_key LIKE ? AND substr(dedupe_key,instr(dedupe_key,':ufc:')+5,10) BETWEEN ? AND ? AND status IN('sent','queued','merged') LIMIT 1").bind(r.owner_id, "art:"+r.owner_id+":ufc:%", ufcWeekStart(jobDay), jobDay).first();
        if (prior) continue;
      }
      // A finished test job for the same day must not block the real daily job.
      const x = await db.prepare(
        "INSERT INTO wa_art_jobs(owner_id,sport,day,status,attempts,test,created_ms,updated_ms) VALUES(?,?,?,'pending',0,0,?,?) " +
        "ON CONFLICT(owner_id,sport,day) DO UPDATE SET status='pending',attempts=0,test=0,theme=NULL,phone=NULL,error=NULL,updated_ms=excluded.updated_ms " +
        "WHERE (wa_art_jobs.test=1 AND wa_art_jobs.status NOT IN('pending','running')) OR (wa_art_jobs.sport='ufc' AND wa_art_jobs.status IN('empty','error') AND wa_art_jobs.updated_ms < excluded.updated_ms - 21600000)"
      ).bind(r.owner_id, sport, jobDay, now, now).run();
      n += x.meta?.changes || 0;
    }
  }
  return n;
}

async function runArtJobs(env) {
  const db = env.WA_DB, now = Date.now();
  if (!env.BROWSER || !env.WA_MEDIA) return { arts: "unavailable" };
  const seeded = await seedArtJobs(env, now);
  // Daily jobs only inside the morning window; test jobs any time.
  const inWindow = brHour(now) >= LIMITS.artFromHour && brHour(now) < LIMITS.artUntilHour;
  const eventDay = ufcEventDay(now);
  const ufcWindow = !!eventDay && brHour(now) >= LIMITS.artFromHour && brHour(now) < 21;
  const jobs = (await db.prepare(
    "SELECT owner_id,sport,day,attempts,test,theme,phone FROM wa_art_jobs WHERE status='pending' AND (test=1 OR (sport<>'ufc' AND day=? AND ?=1) OR (sport='ufc' AND day=? AND ?=1)) ORDER BY test DESC,created_ms LIMIT ?"
  ).bind(brDay(now), inWindow ? 1 : 0, eventDay, ufcWindow ? 1 : 0, LIMITS.artJobsPerRun).all()).results || [];
  if (!jobs.length) return { seeded, rendered: 0 };
  await db.prepare("INSERT OR IGNORE INTO wa_state(key,value,updated_ms) VALUES('art_lock','0',?)").bind(now).run();
  const lock = await db.prepare("UPDATE wa_state SET value=?,updated_ms=? WHERE key='art_lock' AND CAST(value AS INTEGER)<?")
    .bind(String(now + 8 * 60_000), now, now).run();
  if (!lock.meta?.changes) return { seeded, rendered: 0, reason: "locked" };
  let cdp = null, rendered = 0;
  try {
    cdp = await browserSession(env);
    for (const job of jobs) {
      const key = [job.owner_id, job.sport, job.day];
      await db.prepare("UPDATE wa_art_jobs SET status='running',attempts=attempts+1,updated_ms=? WHERE owner_id=? AND sport=? AND day=?").bind(Date.now(), ...key).run();
      let status = "error", error = null;
      try {
        const s = await db.prepare("SELECT phone,art_theme FROM wa_settings WHERE owner_id=?").bind(job.owner_id).first();
        const phone = job.phone || s?.phone;
        if (!phone) throw new Error("no_phone");
        const theme = THEMES.includes(job.theme) ? job.theme : THEMES.includes(s?.art_theme) ? s.art_theme : "purple";
        const renderDay = job.sport === "ufc" ? ufcEventDay(Date.now()) : job.day;
        if (!renderDay) throw Error("no_ufc_event");
        const token = await artToken(env, { o: job.owner_id, s: job.sport, th: theme, d: renderDay, exp: Date.now() + 15 * 60_000 });
        const r = await renderArt(cdp, `${SITE}/render/whatsapp-art?t=${encodeURIComponent(token)}`);
        if (r.status === "ok" && r.images.length) {
          const n = r.images.length;
          for (const [i, img] of r.images.entries()) {
            const bytes = dataUrlBytes(img);
            if (!bytes) continue;
            const mediaKey = `art/${job.day}/${job.owner_id}/${job.sport}-${i + 1}-${Date.now()}.jpg`;
            await env.WA_MEDIA.put(mediaKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });
            await db.prepare(
              "INSERT OR IGNORE INTO wa_outbox(id,dedupe_key,owner_id,phone,kind,text,status,attempts,not_before_ms,created_ms,media_key) VALUES(?,?,?,?,?,?,'queued',0,?,?,?)"
            ).bind(crypto.randomUUID(), `art:${job.owner_id}:${job.sport}:${job.day}:${i + 1}${job.test ? ":t" + Date.now() : ""}`,
              job.owner_id, phone, job.test ? "test" : "art", artCaption(job.sport, job.day, i, n), Date.now(), Date.now() + i, mediaKey).run();
          }
          // Destaque da Rodada: one image per main game, after the daily list.
          for (const [i, sp] of (r.spotlights || []).entries()) {
            const bytes = dataUrlBytes(sp.image);
            if (!bytes) continue;
            const mediaKey = `art/${job.day}/${job.owner_id}/spotlight-${i + 1}-${Date.now()}.jpg`;
            await env.WA_MEDIA.put(mediaKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });
            await db.prepare(
              "INSERT OR IGNORE INTO wa_outbox(id,dedupe_key,owner_id,phone,kind,text,status,attempts,not_before_ms,created_ms,media_key) VALUES(?,?,?,?,?,?,'queued',0,?,?,?)"
            ).bind(crypto.randomUUID(), `art:${job.owner_id}:spotlight:${job.day}:${i + 1}${job.test ? ":t" + Date.now() : ""}`,
              job.owner_id, phone, job.test ? "test" : "art", spotlightCaption(sp), Date.now(), Date.now() + 10 + i, mediaKey).run();
          }
          status = "done"; rendered++;
        } else if (r.status === "empty") status = "empty";
        else error = String(r.message || r.status).slice(0, 120);
      } catch (e) { error = String(e?.message || e).slice(0, 120); }
      const final = status === "error" && job.attempts + 1 < 3 ? "pending" : status;
      await db.prepare("UPDATE wa_art_jobs SET status=?,error=?,updated_ms=? WHERE owner_id=? AND sport=? AND day=?").bind(final, error, Date.now(), ...key).run();
    }
  } catch (e) {
    await setState(db, "art_error", String(e?.message || e).slice(0, 160));
    await db.prepare("UPDATE wa_art_jobs SET status='pending',updated_ms=? WHERE status='running'").bind(Date.now()).run();
  } finally {
    if (cdp) await cdp.close();
    await db.prepare("UPDATE wa_state SET value='0',updated_ms=? WHERE key='art_lock'").bind(Date.now()).run();
  }
  return { seeded, rendered };
}

/* ---------------- WhatsApp assistant wiring ---------------- */
function assistantDeps(env) {
  return {
    sign: async (body) => {
      const key = await signingKey(env.WA_DB);
      if (!key) throw new Error("no_signing_key");
      const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(body)));
      return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
    },
    confirmConversion: (waId)=>confirmConversionReply(env,waId),
    // Human-attendance request: admin Telegram (same direct lane as purchase receipts) + admin WhatsApp.
    notifyAdmin: async (key, body) => {
      if (env.TELEGRAM_DB) {
        const meta = await env.TELEGRAM_DB.prepare("SELECT value FROM service_meta WHERE key='admin_purchase_alerts_v1'").first().catch(() => null);
        let chatId = null;
        try { chatId = JSON.parse(meta?.value || "{}").chat_id; } catch { /* none */ }
        if (/^\d{5,20}$/.test(String(chatId || ""))) {
          const now = Date.now();
          await env.TELEGRAM_DB.prepare("INSERT OR IGNORE INTO direct_telegram_outbox(id,idempotency_key,chat_id,body,status,attempts,next_attempt_ms,created_at_ms) VALUES(?,?,?,?,'pending',0,?,?)")
            .bind(crypto.randomUUID(), key.slice(0, 150), String(chatId), body.slice(0, 4000), now, now).run();
        }
      }
      const adminPhone = normalizePhone(await getState(env.WA_DB, "admin_phone"));
      if (adminPhone) await enqueue(env.WA_DB, { owner: ADMIN_OWNER, phone: adminPhone, kind: "admin", key: "adm:" + key.slice(0, 150), text: body.slice(0, 3000) });
    },
  };
}
async function isAdmin(request, owner) {
  const bearer = request.headers.get("authorization") || "";
  const key = request.headers.get("x-sm-public-key") || request.headers.get("apikey") || "";
  const res = await fetch(AUTH_BASE + "/rest/v1/rpc/has_role", {
    method: "POST", headers: { authorization: bearer, apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ _user_id: owner, _role: "admin" }), signal: AbortSignal.timeout(7000),
  });
  return res.ok && (await res.json().catch(() => false)) === true;
}

/* ---------------- HTTP API for the panel ---------------- */
async function handleApi(request, env, origin, url) {
  if (url.pathname === "/health") return respond({ ok: true, configured: !!env.WHAPI_TOKEN }, 200, origin);
  if (!url.pathname.startsWith("/v1/")) return respond({ error: "not_found" }, 404, origin);
  if (!env.WA_DB) return respond({ error: "unavailable" }, 503, origin);
  let owner;
  try { owner = await userFromRequest(request); } catch { return respond({ error: "auth_unavailable" }, 503, origin); }
  if (!owner) return respond({ error: "Sessão expirada. Entre novamente." }, 401, origin);
  const db = env.WA_DB;

  if(request.method==="POST"&&url.pathname==="/v1/activation/read-mac"){
    if(!await activationPhotoAccess(env,assistantDeps(env),owner))return respond({error:"Recurso disponível para assinantes ativos e revendas com acesso."},403,origin);
    const mime=(request.headers.get("content-type")||"").split(";")[0].toLowerCase();
    if(!["image/jpeg","image/png","image/webp"].includes(mime)||!request.body)return respond({error:"Envie uma foto JPG, PNG ou WebP."},400,origin);
    const reader=request.body.getReader(),parts=[];let n=0;
    for(;;){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>4*1024*1024){await reader.cancel();return respond({error:"Foto acima de 4 MB."},413,origin);}parts.push(x.value);}
    const bytes=new Uint8Array(n);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}
    try{const mac=await readActivationPhoto(env,owner,bytes,mime);return mac?respond({mac},200,origin):respond({error:"MAC único e legível não encontrado. Digite ou envie outra foto."},422,origin);}
    catch{return respond({error:"Leitura indisponível ou limite diário atingido. Digite o MAC manualmente."},503,origin);}
  }

  if (url.pathname.startsWith("/v1/admin/ai/")) {
    if (!(await isAdmin(request, owner).catch(() => false))) return respond({ error: "Acesso exclusivo da administração." }, 403, origin);
    const r = await handleAdminApi(request, env, url, assistantDeps(env));
    const out = new Response(r.body, r);
    for (const [k, v] of Object.entries(cors(origin))) out.headers.set(k, v);
    return out;
  }

  if(url.pathname==="/v1/conversion")return conversionApi(request,env,owner,origin);
  if(url.pathname==="/v1/admin/conversion"&&request.method==="GET"){
    if(!(await isAdmin(request,owner).catch(()=>false)))return respond({error:"Acesso exclusivo da administração."},403,origin);
    return respond(await conversionAdmin(db),200,origin);
  }
  if (request.method === "GET" && url.pathname === "/v1/settings") {
    const row = await db.prepare("SELECT phone,enabled,alerts,reminders,activations,art_football,art_basketball,art_ufc,art_theme,art_consent FROM wa_settings WHERE owner_id=?").bind(owner).first();
    return respond({ settings: row ? { phone: row.phone, enabled: !!row.enabled, alerts: !!row.alerts, reminders: !!row.reminders, activations: !!row.activations,
      artFootball: !!row.art_football, artBasketball: !!row.art_basketball, artUfc: !!row.art_ufc, artTheme: THEMES.includes(row.art_theme) ? row.art_theme : "purple",
      artConsent: row.art_consent === null || row.art_consent === undefined ? null : row.art_consent === 1 } : null,
      serviceReady: !!env.WHAPI_TOKEN }, 200, origin);
  }
  if (request.method === "POST" && url.pathname === "/v1/settings") {
    const input = await request.json().catch(() => null);
    const phone = normalizePhone(input?.phone);
    const enabled = bool(input?.enabled, 1);
    if (enabled && !phone) return respond({ error: "Informe o WhatsApp com DDD, por exemplo: 85 99999-9999." }, 400, origin);
    const prev = await db.prepare("SELECT phone,enabled FROM wa_settings WHERE owner_id=?").bind(owner).first();
    const now = Date.now();
    const finalPhone = phone || prev?.phone;
    const account=await conversionAccount(env,owner);
    if(account?.operationalAccess!==true)return respond({error:"Confirme seu WhatsApp nas boas-vindas ou ative sua assinatura."},403,origin);
    if (!finalPhone) return respond({ error: "Informe o WhatsApp com DDD." }, 400, origin);
    if (enabled && env.WHAPI_TOKEN && finalPhone !== prev?.phone) {
      const wa = await resolveWaId(env, finalPhone);
      if (wa === null) return respond({ error: "Esse número não tem WhatsApp. Confira o DDD e os dígitos." }, 400, origin);
    }
    await db.prepare(
      "INSERT INTO wa_settings(owner_id,phone,enabled,alerts,reminders,activations,art_football,art_basketball,art_ufc,art_theme,created_ms,updated_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(owner_id) DO UPDATE SET phone=excluded.phone,enabled=excluded.enabled,alerts=excluded.alerts,reminders=excluded.reminders,activations=excluded.activations," +
      "art_football=excluded.art_football,art_basketball=excluded.art_basketball,art_ufc=excluded.art_ufc,art_theme=excluded.art_theme,updated_ms=excluded.updated_ms"
    ).bind(owner, finalPhone, enabled, bool(input?.alerts, 1), bool(input?.reminders, 1), bool(input?.activations, 1),
      bool(input?.artFootball, 0), bool(input?.artBasketball, 0), bool(input?.artUfc, 0),
      THEMES.includes(input?.artTheme) ? input.artTheme : "purple", now, now).run();
    // Turning a banner on in the settings screen is an explicit opt-in; turning all off is an opt-out.
    const anyArt = bool(input?.artFootball, 0) || bool(input?.artBasketball, 0) || bool(input?.artUfc, 0);
    if (anyArt && input?.artConsent === true)
      await db.prepare("UPDATE wa_settings SET art_consent=1,art_consent_ms=? WHERE owner_id=?").bind(now, owner).run();
    else if (!anyArt)
      await db.prepare("UPDATE wa_settings SET art_consent=0,art_consent_ms=? WHERE owner_id=? AND art_consent=1").bind(now, owner).run();
    if (enabled && (!prev || !prev.enabled || prev.phone !== finalPhone))
      await enqueue(db, { owner, phone: finalPhone, kind: "welcome", key: `welcome:${owner}:${finalPhone}:${brDate(now)}`, text: msg.welcome() });
    return respond({ ok: true, phone: finalPhone }, 200, origin);
  }
  // Panel prompt: the customer decides whether automatic banners may be sent to their WhatsApp.
  if (request.method === "POST" && url.pathname === "/v1/art-consent") {
    const input = await request.json().catch(() => null);
    if (typeof input?.accept !== "boolean") return respond({ error: "Resposta inválida." }, 400, origin);
    const row = await db.prepare("SELECT art_football,art_basketball,art_ufc FROM wa_settings WHERE owner_id=?").bind(owner).first();
    if (!row) return respond({ error: "Cadastre seu WhatsApp primeiro em Avisos no WhatsApp." }, 404, origin);
    const now = Date.now();
    if (input.accept) {
      const none = !row.art_football && !row.art_basketball && !row.art_ufc;
      await db.prepare(`UPDATE wa_settings SET art_consent=1,art_consent_ms=?${none ? ",art_football=1" : ""},updated_ms=? WHERE owner_id=?`).bind(now, now, owner).run();
    } else {
      await db.prepare("UPDATE wa_settings SET art_consent=0,art_consent_ms=?,updated_ms=? WHERE owner_id=?").bind(now, now, owner).run();
      await db.prepare("UPDATE wa_outbox SET status='skipped',last_error='art_consent_declined' WHERE owner_id=? AND kind='art' AND status='queued'").bind(owner).run();
    }
    return respond({ ok: true, artConsent: input.accept }, 200, origin);
  }
  if (request.method === "POST" && url.pathname === "/v1/test") {
    const row = await db.prepare("SELECT phone,enabled FROM wa_settings WHERE owner_id=?").bind(owner).first();
    if (!row?.enabled) return respond({ error: "Ative os avisos no WhatsApp primeiro." }, 400, origin);
    const n = (await db.prepare("SELECT COUNT(*) n FROM wa_outbox WHERE owner_id=? AND kind='test' AND created_ms>?").bind(owner, Date.now() - 86400_000).first())?.n ?? 0;
    if (n >= LIMITS.testsPerDay) return respond({ error: "Limite de testes de hoje atingido. Tente amanhã." }, 429, origin);
    await enqueue(db, { owner, phone: row.phone, kind: "test", key: `test:${owner}:${Date.now()}`, text: msg.test() });
    return respond({ ok: true, queued: true, serviceReady: !!env.WHAPI_TOKEN }, 200, origin);
  }
  return respond({ error: "not_found" }, 404, origin);
}


/** Telegram server-to-server bridge. Only the official bot token is accepted.
 * The site resolves the linked chat before calling; the shared paid-access check
 * and OCR quotas are rechecked here. No bot token, file path or photo is logged.
 */
async function telegramMacPhoto(request,env){
 const fail=(error,status=400)=>Response.json({error},{status,headers:{"cache-control":"no-store"}});
 if(request.method!=="POST"||request.headers.has("origin"))return fail("not_found",404);
 const token=request.headers.get("authorization")?.replace(/^Bearer /,"")||"";
 if(!/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(token))return fail("unauthorized",401);
 const raw=await request.text();if(raw.length>1500)return fail("invalid_input",400);
 let p;try{p=JSON.parse(raw);}catch{return fail("invalid_input",400);}
 if(!/^[0-9a-f-]{36}$/i.test(p?.owner||"")||!/^[A-Za-z0-9_-]{10,250}$/.test(p?.fileId||""))return fail("invalid_input",400);
 try{
  const base="https://api.telegram.org/bot"+token;
  const me=await fetch(base+"/getMe",{redirect:"error",signal:AbortSignal.timeout(7000)});const identity=await me.json();
  if(!me.ok||identity?.ok!==true||identity.result?.is_bot!==true||String(identity.result?.username||"").toLowerCase()!=="monitordefluxobot")return fail("unauthorized",401);
  if(!await activationPhotoAccess(env,assistantDeps(env),p.owner))return fail("not_entitled",403);
  const meta=await fetch(base+"/getFile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({file_id:p.fileId}),redirect:"error",signal:AbortSignal.timeout(8000)});
  const data=await meta.json(),file=data?.result?.file_path;
  if(!meta.ok||!data.ok||typeof file!=="string"||!/^photos\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(file)||Number(data.result.file_size)>4*1024*1024)return fail("invalid_photo",422);
  const image=await fetch("https://api.telegram.org/file/bot"+token+"/"+file,{redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!image.ok||!image.body)return fail("photo_unavailable",503);
  const reader=image.body.getReader(),parts=[];let n=0;for(;;){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>4*1024*1024){await reader.cancel();return fail("invalid_photo",413);}parts.push(x.value);}
  const bytes=new Uint8Array(n);let at=0;for(const b of parts){bytes.set(b,at);at+=b.length;}
  const mime=/\.png$/i.test(file)?"image/png":/\.webp$/i.test(file)?"image/webp":"image/jpeg";
  const mac=await readActivationPhoto(env,p.owner,bytes,mime);
  return mac?Response.json({mac},{headers:{"cache-control":"no-store"}}):fail("mac_not_readable",422);
 }catch{return fail("photo_unavailable",503);}
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if(url.pathname==="/internal/telegram/read-mac")return telegramMacPhoto(request,env);
    // Whapi webhook (server-to-server, no Origin). Authenticity is checked per message via the Whapi API.
    if (url.pathname === "/v1/whapi/webhook") {
      try { return await handleWebhook(request, env, ctx, assistantDeps(env)); }
      catch { return Response.json({ ok: false }, { status: 500 }); }
    }
    const origin = request.headers.get("origin") || "";
    if (request.method === "OPTIONS") {
      if (!ORIGINS.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (origin && !ORIGINS.has(origin)) return respond({ error: "forbidden_origin" }, 403, origin);
    try { return await handleApi(request, env, origin, url); }
    catch { return respond({ error: "Não foi possível processar. Tente novamente." }, 503, origin); }
  },
  async scheduled(event, env, ctx) {
    if (!env.WA_DB) return;
    ctx.waitUntil((async () => {
      let c = null, d = null;
      try { await dispatchAdminRenewal(env,assistantDeps(env)); } catch(e) { await setState(env.WA_DB,"admin_renewal_error",String(e?.message||e).slice(0,120)).catch(()=>{}); }
      try { await syncConversionBatch(env); } catch(e) { await setState(env.WA_DB,"conversion_error",String(e?.message||e).slice(0,120)).catch(()=>{}); }
      try { c = await collect(env); } catch (e) { await setState(env.WA_DB, "collect_error", String(e?.message || e).slice(0, 120)).catch(() => {}); }
      try { d = await dispatch(env); } catch (e) { await setState(env.WA_DB, "dispatch_error", String(e?.message || e).slice(0, 120)).catch(() => {}); }
      await setState(env.WA_DB, "last_run", JSON.stringify({ at: new Date().toISOString(), c, d })).catch(() => {});
      try { await sweepPixMessages(env, assistantDeps(env)); }
      catch (e) { await setState(env.WA_DB, "pix_sweep_error", String(e?.message || e).slice(0, 160)).catch(() => {}); }
      try { const a = await runArtJobs(env); await setState(env.WA_DB, "last_art_run", JSON.stringify({ at: new Date().toISOString(), ...a })); }
      catch (e) { await setState(env.WA_DB, "art_error", String(e?.message || e).slice(0, 160)).catch(() => {}); }
    })());
  },
};
