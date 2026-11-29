// Stream Monitor — Cloudflare Auth (STAGING ONLY). Pure logic over an injected store.
// Never logs or returns passwords, hashes or raw tokens except the session/CSRF cookie values to the owner.
const enc = new TextEncoder();
export const PBKDF2_ITERATIONS = 100000; // Workers WebCrypto maximum
export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;
export const RECOVERY_TTL_MS = 30 * 60 * 1000;
export const LOCK_MAX_FAILURES = 5;
export const LOCK_WINDOW_MS = 15 * 60 * 1000;
export const SESSION_COOKIE = "__Host-sm_session";
export const CSRF_COOKIE = "__Host-sm_csrf";

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
export const randomToken = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export async function sha256(s) { return b64u(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0;
}
export const normalizeEmail = (e) => String(e ?? "").trim().toLowerCase();
const validPassword = (p) => typeof p === "string" && p.length >= 8 && p.length <= 1024;
const validEmail = (e) => typeof e === "string" && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function hashPassword(password, iterations = PBKDF2_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return `pbkdf2-sha256$${iterations}$${b64u(salt)}$${b64u(bits)}`;
}
export async function verifyPassword(password, stored) {
  const [alg, it, salt, hash] = String(stored ?? "").split("$");
  if (!validPassword(password) || alg !== "pbkdf2-sha256" || !salt || !hash ||
      !/^\d+$/.test(it ?? "") || Number(it) < 1000 || Number(it) > PBKDF2_ITERATIONS ||
      !/^[A-Za-z0-9_-]{22}$/.test(salt) || !/^[A-Za-z0-9_-]{43}$/.test(hash)) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromB64u(salt), iterations: Number(it) }, key, 256);
  return safeEqual(b64u(bits), hash);
}
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
export const csrfFor = (secret, sessionId) => hmac(secret, `csrf:${sessionId}`);

/** Origin + double-submit CSRF check for state-changing requests. */
export async function checkCsrf({ method, origin, headerToken, cookieToken, sessionId, secret, allowedOrigins }) {
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  if (!origin || !allowedOrigins.includes(origin)) return false;
  if (!headerToken || !safeEqual(headerToken, cookieToken ?? "")) return false;
  if (!sessionId) return true; // pre-session (login): origin + double submit only
  return safeEqual(headerToken, await csrfFor(secret, sessionId));
}

export function createAuth({ store, secret, now = () => Date.now(), allowedEmails = null, sourceVerifier = null }) {
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must have at least 32 chars");
  const allowed = (email) => !allowedEmails || allowedEmails.includes(email);

  async function issueSession(userId, family = randomToken(12)) {
    const token = randomToken();
    const id = await sha256(token);
    const t = now();
    await store.insertSession({ id, user_id: userId, family, created_at: t, last_seen_at: t, expires_at: t + SESSION_ABSOLUTE_MS, revoked_at: null });
    return { token, sessionId: id, csrf: await csrfFor(secret, id) };
  }

  async function lockedOut(email) {
    return (await store.countFailures(email, now() - LOCK_WINDOW_MS)) >= LOCK_MAX_FAILURES;
  }

  return {
    async register(emailIn, password, roles = ["user"]) {
      const email = normalizeEmail(emailIn);
      if (!validEmail(email)) return { ok: false, error: "invalid_email" };
      if (!allowed(email)) return { ok: false, error: "not_allowed" };
      if (!validPassword(password)) return { ok: false, error: "weak_password" };
      if (await store.getUserByEmail(email)) return { ok: false, error: "exists" };
      const user = { id: crypto.randomUUID(), email, password_hash: await hashPassword(password), source: "local", parent_id: null, created_at: now() };
      await store.insertUser(user);
      for (const r of roles) await store.addRole(user.id, r);
      return { ok: true, userId: user.id };
    },

    /** Login. Transfer: when no local hash exists, verify once against the source auth and store a NEW hash (never copies the source hash). */
    async login(emailIn, password) {
      const email = normalizeEmail(emailIn);
      if (!validEmail(email) || !validPassword(password) || !allowed(email)) return { ok: false, error: "invalid_credentials" };
      if (await lockedOut(email)) return { ok: false, error: "locked" };
      let user = await store.getUserByEmail(email);
      if (user?.disabled) return { ok: false, error: "invalid_credentials" };
      let ok = false;
      if (user?.password_hash) ok = await verifyPassword(password, user.password_hash);
      else if (sourceVerifier) {
        const src = await sourceVerifier(email, password); // { ok, sourceUserId }
        // Never bind a verified origin password to another mirrored identity.
        if (src?.ok && src.sourceUserId && (!user || user.id === src.sourceUserId)) {
          const hash = await hashPassword(password);
          if (user) {
            // Compare-and-set: a concurrent recovery, disable or transfer wins over this stale verification.
            ok = await store.setPasswordHash(user.id, hash, "transferred");
          } else {
            user = { id: src.sourceUserId, email, password_hash: hash, source: "transferred", parent_id: null, created_at: now() };
            await store.insertUser(user); await store.addRole(user.id, "user"); ok = true;
          }
        }
      }
      if (!ok || !user) { await store.recordFailure(email, now()); return { ok: false, error: "invalid_credentials" }; }
      await store.clearFailures(email);
      return { ok: true, userId: user.id, ...(await issueSession(user.id)) };
    },

    /** Validates and rolls the session. Reuse of a rotated token revokes the whole family (replay protection). */
    async authenticate(token, { rotate = false } = {}) {
      if (!token) return null;
      const s = await store.getSession(await sha256(token));
      const t = now();
      if (!s) return null;
      if (s.revoked_at) { if (s.rotated) await store.revokeFamily(s.family, t); return null; }
      if (t >= s.expires_at || t - s.last_seen_at >= SESSION_IDLE_MS) { await store.revokeSession(s.id, t); return null; }
      const user = await store.getUserById(s.user_id);
      if (!user || user.disabled) return null;
      const roles = await store.getRoles(user.id);
      if (rotate) {
        const token = randomToken(), id = await sha256(token);
        // CAS and successor insert share one D1 transaction. Rotation never extends the family lifetime.
        const won = await store.rotateSession(s.id, { id, user_id: s.user_id, family: s.family,
          created_at: s.created_at, last_seen_at: t, expires_at: s.expires_at }, t);
        if (!won) { await store.revokeFamily(s.family, t); return null; }
        const next = { token, sessionId: id, csrf: await csrfFor(secret, id) };
        return { user: { id: user.id, email: user.email, parent_id: user.parent_id }, roles, rotated: next };
      }
      await store.touchSession(s.id, t);
      return { user: { id: user.id, email: user.email, parent_id: user.parent_id }, roles, sessionId: s.id };
    },

    async logout(token) { if (token) await store.revokeSession(await sha256(token), now()); return { ok: true }; },
    async logoutAll(userId) { await store.revokeUserSessions(userId, now()); return { ok: true }; },

    /** Internal recovery preparation only. Caller must persist/deliver _deliver privately; never expose it over HTTP. */
    async requestRecovery(emailIn) {
      const email = normalizeEmail(emailIn);
      if (!validEmail(email) || !allowed(email)) return { ok: true };
      const user = await store.getUserByEmail(email);
      if (!user || user.disabled) return { ok: true };
      const token = randomToken();
      await store.insertRecovery({ id: await sha256(token), user_id: user.id, expires_at: now() + RECOVERY_TTL_MS, used_at: null });
      return { ok: true, _deliver: { userId: user.id, token } };
    },
    async completeRecovery(token, newPassword) {
      if (!validPassword(newPassword)) return { ok: false, error: "weak_password" };
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return { ok: false, error: "invalid_token" };
      const r = await store.getRecovery(await sha256(String(token)));
      if (!r || r.used_at !== null || now() >= r.expires_at) return { ok: false, error: "invalid_token" };
      const user = await store.getUserById(r.user_id);
      if (!user || user.disabled || !allowed(user.email)) return { ok: false, error: "invalid_token" };
      // Consume, change password and revoke sessions atomically; a failure cannot burn the recovery token alone.
      if (!await store.completeRecovery(r.id, await hashPassword(newPassword), now())) return { ok: false, error: "invalid_token" };
      return { ok: true };
    },
  };
}

/** Tenant isolation: admin sees all; owner sees own; reseller sees descendants via parent_id chain. */
export async function canAccess(store, actor, ownerId) {
  if (!actor || !ownerId) return false;
  if (actor.roles.includes("admin")) return true;
  if (actor.user.id === ownerId) return true;
  if (!actor.roles.some((role) => role === "reseller" || role === "sub_reseller")) return false;
  let cur = ownerId;
  for (let depth = 0; depth < 10 && cur; depth++) {
    const u = await store.getUserById(cur);
    if (!u?.parent_id) return false;
    if (u.parent_id === actor.user.id) return true;
    cur = u.parent_id;
  }
  return false;
}
