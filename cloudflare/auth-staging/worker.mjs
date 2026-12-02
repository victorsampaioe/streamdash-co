// STAGING ONLY. Not routed to streammonitor.site. Requires AUTH_SECRET, ALLOWED_ORIGINS, STAGING_ALLOWED_EMAILS.
import { createAuth, checkCsrf, randomToken, csrfFor, SESSION_COOKIE, CSRF_COOKIE, SESSION_ABSOLUTE_MS } from "./auth-core.mjs";
import { d1Store } from "./d1-store.mjs";
import {recoveryEnabled,sendRecovery,recoveryForm} from "./recovery-delivery.mjs";
import {signupEnabled,requestSignup,completeSignup,signupForm} from "./signup.mjs";

const json = (b, s = 200, h = {}) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });
const cookies = (req) => Object.fromEntries((req.headers.get("cookie") ?? "").split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)]; }));
const setCookie = (n, v, maxAge, httpOnly = true) => `${n}=${v}; Path=/; Secure; SameSite=Lax; Max-Age=${maxAge}${httpOnly ? "; HttpOnly" : ""}`;
const list = (s) => String(s ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);

/** Source verifier: checks the password with the current auth once (password grant). Disabled unless TRANSFER_ENABLED=true. */
function sourceVerifier(env) {
  if (env.TRANSFER_ENABLED !== "true" || !env.SOURCE_AUTH_URL || !env.SOURCE_PUBLISHABLE_KEY) return null;
  return async (email, password) => {
    const r = await fetch(`${env.SOURCE_AUTH_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SOURCE_PUBLISHABLE_KEY, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    if (!r.ok) return { ok: false };
    const b = await r.json();
    // Revoke the throwaway source session so the transfer leaves no extra live session at the origin.
    if (b.access_token) await fetch(`${env.SOURCE_AUTH_URL}/auth/v1/logout?scope=local`, { method: "POST", headers: { apikey: env.SOURCE_PUBLISHABLE_KEY, authorization: `Bearer ${b.access_token}` } }).catch(() => {});
    return { ok: Boolean(b.user?.id), sourceUserId: b.user?.id };
  };
}


// Self-service UI for the allowlisted isolated pilot, never the production origin.
function isolatedAuthPage() {
  const nonce=crypto.randomUUID().replaceAll("-","");
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stream Monitor — Cadastro de teste Cloudflare</title><style nonce="${nonce}">*{box-sizing:border-box}body{font:16px system-ui,sans-serif;background:#071426;color:#eef5ff;margin:0;padding:24px}main{max-width:460px;margin:5vh auto}section{padding:22px;border:1px solid #2b466a;border-radius:16px;margin:16px 0;background:#0e213b}label{display:block;margin:12px 0 6px}input,button{font:inherit;width:100%;padding:12px;border-radius:9px;border:1px solid #486388}input{background:#071426;color:white}button{background:#2967df;color:white;font-weight:700;margin-top:14px;cursor:pointer}button:disabled{opacity:.6}p{line-height:1.5}small{color:#a6c4e9}</style></head><body><main><h1>Stream Monitor</h1><p>Cadastro de teste na Cloudflare</p><p><small>Ambiente isolado, exclusivo para o e-mail autorizado. Não cria assinatura, não libera o painel principal nem altera sua conta existente. Use uma senha nova, exclusiva para este teste.</small></p><section><h2>Criar conta de teste</h2><form id="signup"><label for="signup-email">E-mail autorizado</label><input id="signup-email" type="email" autocomplete="email" maxlength="254" required><button>Solicitar cadastro</button></form><p id="signup-status" role="status"></p></section><section><h2>Entrar na conta de teste</h2><form id="login"><label for="login-email">E-mail</label><input id="login-email" type="email" autocomplete="username" maxlength="254" required><label for="password">Senha de teste</label><input id="password" type="password" autocomplete="current-password" maxlength="1024" required><button>Entrar</button></form><p id="login-status" role="status"></p><button id="logout" type="button" hidden>Sair</button></section><section id="panel" hidden><h2>Minha conta</h2><p id="profile-name"></p><p id="profile-credits"></p><h3>Minha assinatura</h3><p id="plan-status"></p><p><small>Consulta de conta de teste. Compras, Pix, serviços premium e migração de contas existentes ainda não estão liberados.</small></p><p><a style="color:#a6c4e9" href="https://streammonitor.site/ativacao-de-aplicativos" target="_blank" rel="noopener noreferrer">Consultar catálogo público de aplicativos</a></p></section></main><script nonce="${nonce}">const byId=id=>document.getElementById(id);async function post(path,body){const c=await fetch('/auth/csrf',{credentials:'same-origin',cache:'no-store'});if(!c.ok)throw Error();const {csrf}=await c.json();const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json','x-csrf-token':csrf},body:JSON.stringify(body)});if(!r.ok)throw Error();return r}async function session(){const r=await fetch('/auth/account',{credentials:'same-origin',cache:'no-store'});if(r.status===401)return false;if(!r.ok)throw Error();const b=await r.json();if(!b.profile||b.scope!=='ISOLATED_PILOT')throw Error();byId('profile-name').textContent='Usuário: '+b.profile.username;byId('profile-credits').textContent='Créditos: '+b.profile.credits;byId('plan-status').textContent=b.access.state==='inactive'?'Sem assinatura ativa (conta de teste).':'Estado indisponível.';return true}function status(ok){byId('login-status').textContent=ok?'Login confirmado na Cloudflare. Sessão de teste ativa.':'';byId('logout').hidden=!ok;byId('panel').hidden=!ok;if(!ok){byId('profile-name').textContent='';byId('profile-credits').textContent='';byId('plan-status').textContent=''}}byId('signup').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await post('/auth/signup/request',{email:byId('signup-email').value.trim()});byId('signup-status').textContent='Se este e-mail estiver autorizado e ainda não tiver conta de teste, receberá o link de confirmação. Após definir sua senha, volte a esta página para entrar.'}catch{byId('signup-status').textContent='Não foi possível solicitar o cadastro.'}finally{b.disabled=false}});byId('login').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await post('/auth/login',{email:byId('login-email').value.trim(),password:byId('password').value});if(!await session())throw Error();status(true)}catch{byId('login-status').textContent='Não foi possível entrar. Confira o e-mail e a senha de teste.'}finally{byId('password').value='';b.disabled=false}});byId('logout').addEventListener('click',async()=>{try{await post('/auth/logout',{});status(false)}catch{byId('login-status').textContent='Não foi possível sair. Tente novamente.'}});session().then(status).catch(()=>{status(false);byId('login-status').textContent='Não foi possível consultar o perfil de teste.'});</script></body></html>`;
  return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-frame-options":"DENY","x-robots-tag":"noindex,nofollow","content-security-policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"}});
}

export default {
  async fetch(req, env) {
    if (env.AUTH_STAGING_ENABLED !== "true") return json({ error: "disabled" }, 503);
    const url = new URL(req.url), c = cookies(req), allowedOrigins = list(env.ALLOWED_ORIGINS);
    if(url.pathname==="/auth/recover/form"&&req.method==="GET")return recoveryEnabled(env,url.origin)&&!url.search?recoveryForm():json({error:"recovery_delivery_not_configured"},503);
    if(url.pathname==="/auth/signup"&&req.method==="GET")return signupEnabled(env,url.origin)&&!url.search?isolatedAuthPage():json({error:"signup_disabled"},503);
    if(url.pathname==="/auth/signup/form"&&req.method==="GET")return signupEnabled(env,url.origin)&&!url.search?signupForm():json({error:"signup_disabled"},503);
    const store = d1Store(env.AUTH_DB);
    const auth = createAuth({ store, secret: env.AUTH_SECRET, allowedEmails: list(env.STAGING_ALLOWED_EMAILS), sourceVerifier: sourceVerifier(env) });
    const current = c[SESSION_COOKIE] ? await auth.authenticate(c[SESSION_COOKIE]) : null;
    const csrfOk = await checkCsrf({ method: req.method, origin: req.headers.get("origin")?.toLowerCase(), headerToken: req.headers.get("x-csrf-token"), cookieToken: c[CSRF_COOKIE], sessionId: current?.sessionId, secret: env.AUTH_SECRET, allowedOrigins });
    if (url.pathname === "/auth/csrf" && req.method === "GET") { const t = current ? await csrfFor(env.AUTH_SECRET, current.sessionId) : randomToken(); return json({ csrf: t }, 200, { "set-cookie": setCookie(CSRF_COOKIE, t, 600, false) }); }
    if (!csrfOk) return json({ error: "csrf" }, 403);
    let body = {};
    if (req.method === "POST") {
      if (req.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return json({ error: "invalid_content_type" }, 415);
      // Bound streaming reads as well as Content-Length (which is caller-controlled).
      const reader = req.body?.getReader();
      let raw = "", bytes = 0;
      const decoder = new TextDecoder();
      if (reader) {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.byteLength;
          if (bytes > 4096) { await reader.cancel(); return json({ error: "payload_too_large" }, 413); }
          raw += decoder.decode(chunk.value, { stream: true });
        }
        raw += decoder.decode();
      }
      try { body = JSON.parse(raw || "{}"); } catch { return json({ error: "invalid_payload" }, 400); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_payload" }, 400);
    }
    const sessionHeaders = (s) => { const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" }); h.append("set-cookie", setCookie(SESSION_COOKIE, s.token, SESSION_ABSOLUTE_MS / 1000)); h.append("set-cookie", setCookie(CSRF_COOKIE, s.csrf, SESSION_ABSOLUTE_MS / 1000, false)); return h; };
    switch (`${req.method} ${url.pathname}`) {
      case "POST /auth/signup/request": {try{const r=await requestSignup({env,store,origin:url.origin,email:body.email,ip:req.headers.get("cf-connecting-ip")});return json(r.body,r.status);}catch{return json({error:"signup_unavailable"},503);}}
      case "POST /auth/signup/complete": {try{const r=await completeSignup({env,store,origin:url.origin,token:body.token,password:body.password});return json(r.body,r.status);}catch{return json({error:"signup_unavailable"},503);}}
      case "POST /auth/login": { const r = await auth.login(body.email, body.password); if (!r.ok) return json({ error: r.error }, r.error === "locked" ? 429 : 401); return new Response(JSON.stringify({ ok: true, csrf: r.csrf }), { headers: sessionHeaders(r) }); }
      case "GET /auth/me": return current ? json({ user: current.user, roles: current.roles }) : json({ error: "unauthenticated" }, 401);
      case "GET /auth/account": {
        if (!current) return json({error:"unauthenticated"},401);
        const profile=await store.getProfile(current.user.id);
        if (!profile) return json({error:"profile_unavailable"},503);
        return json({profile,roles:current.roles,access:{state:"inactive",authoritative:false},scope:"ISOLATED_PILOT"});
      }
      // Native, locally-created pilot accounts only. Never treat these
      // responses as authoritative entitlement or settlement decisions.
      case "GET /v1/account": {
        if (!current) return json({error:"unauthenticated"},401);
        const profile=await store.getProfile(current.user.id);
        const local=await store.getUserById(current.user.id);
        if (!profile || local?.source!=="local" || !current.roles.includes("customer")) return json({error:"profile_unavailable"},503);
        return json({ok:true,mode:"NATIVE_PILOT_READ_ONLY",profile:{user_id:profile.user_id,username:profile.username,display_name:profile.username,credits:profile.credits,imported_at:new Date(profile.created_at).toISOString()},roles_snapshot:current.roles,wallet_credits:null,subscriptions:[],active_subscriptions_snapshot:[],payments:[],financial_available:false});
      }
      case "GET /v1/servers": {
        if (!current) return json({error:"unauthenticated"},401);
        const profile=await store.getProfile(current.user.id);
        const local=await store.getUserById(current.user.id);
        if (!profile || local?.source!=="local" || !current.roles.includes("customer")) return json({error:"profile_unavailable"},503);
        return json({ok:true,mode:"NATIVE_PILOT_READ_ONLY",servers:[],inventory_available:false});
      }
      case "POST /auth/refresh": { const r = await auth.authenticate(c[SESSION_COOKIE], { rotate: true }); if (!r) return json({ error: "unauthenticated" }, 401); return new Response(JSON.stringify({ ok: true, csrf: r.rotated.csrf }), { headers: sessionHeaders(r.rotated) }); }
      case "POST /auth/logout": await auth.logout(c[SESSION_COOKIE]); return json({ ok: true }, 200, { "set-cookie": setCookie(SESSION_COOKIE, "", 0) });
      case "POST /auth/logout-all": if (!current) return json({ error: "unauthenticated" }, 401); await auth.logoutAll(current.user.id); return json({ ok: true }, 200, { "set-cookie": setCookie(SESSION_COOKIE, "", 0) });
      case "POST /auth/recover": {
        try{const r=await sendRecovery({auth,store,env,email:body.email,ip:req.headers.get("cf-connecting-ip"),origin:url.origin});return json(r.body,r.status);}
        catch{return json({error:"recovery_unavailable"},503);}
      }
      case "POST /auth/recover/complete": { if(!recoveryEnabled(env,url.origin))return json({error:"recovery_delivery_not_configured"},503); const r = await auth.completeRecovery(body.token, body.password); return json(r, r.ok ? 200 : 400); }
      default: return json({ error: "not_found" }, 404);
    }
  },
};
