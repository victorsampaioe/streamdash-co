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

export default {
  async fetch(req, env) {
    if (env.AUTH_STAGING_ENABLED !== "true") return json({ error: "disabled" }, 503);
    const url = new URL(req.url), c = cookies(req), allowedOrigins = list(env.ALLOWED_ORIGINS);
    if(url.pathname==="/auth/recover/form"&&req.method==="GET")return recoveryEnabled(env,url.origin)&&!url.search?recoveryForm():json({error:"recovery_delivery_not_configured"},503);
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
