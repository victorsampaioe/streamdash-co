import { describe, it, expect } from "vitest";
import { createAuth, canAccess, checkCsrf, csrfFor, hashPassword, verifyPassword, SESSION_IDLE_MS, SESSION_ABSOLUTE_MS, LOCK_MAX_FAILURES } from "./auth-core.mjs";
import { memoryStore } from "./memory-store.mjs";
const SECRET = "x".repeat(40);
const setup = (opts = {}) => { let t = 1_000_000; const store = memoryStore(); const clock = { now: () => t, adv: (ms) => (t += ms) }; return { store, clock, auth: createAuth({ store, secret: SECRET, now: clock.now, ...opts }) }; };

describe("auth staging", () => {
  it("hash never equals password and verifies", async () => {
    const h = await hashPassword("segredo123", 1000);
    expect(h).not.toContain("segredo123");
    expect(await verifyPassword("segredo123", h)).toBe(true);
    expect(await verifyPassword("errado123", h)).toBe(false);
  });
  it("login, session, logout", async () => {
    const { auth } = setup();
    await auth.register("A@x.com", "senha-forte");
    const r = await auth.login("a@x.com", "senha-forte");
    expect(r.ok).toBe(true);
    expect((await auth.authenticate(r.token)).user.email).toBe("a@x.com");
    await auth.logout(r.token);
    expect(await auth.authenticate(r.token)).toBeNull();
  });
  it("idle expiry", async () => {
    const { auth, clock } = setup();
    await auth.register("a@x.com", "senha-forte");
    const r = await auth.login("a@x.com", "senha-forte");
    clock.adv(SESSION_IDLE_MS + 1);
    expect(await auth.authenticate(r.token)).toBeNull();
  });
  it("rotation replay revokes the whole family", async () => {
    const { auth } = setup();
    await auth.register("a@x.com", "senha-forte");
    const r = await auth.login("a@x.com", "senha-forte");
    const next = (await auth.authenticate(r.token, { rotate: true })).rotated;
    expect(await auth.authenticate(r.token)).toBeNull(); // replay of old token
    expect(await auth.authenticate(next.token)).toBeNull(); // family revoked
  });
  it("locks after repeated failures", async () => {
    const { auth } = setup();
    await auth.register("a@x.com", "senha-forte");
    for (let i = 0; i < LOCK_MAX_FAILURES; i++) await auth.login("a@x.com", "errada-xx");
    expect((await auth.login("a@x.com", "senha-forte")).error).toBe("locked");
  });
  it("staging allowlist isolates real accounts", async () => {
    const { auth } = setup({ allowedEmails: ["teste@x.com"] });
    expect((await auth.register("cliente@real.com", "senha-forte")).error).toBe("not_allowed");
    expect((await auth.login("cliente@real.com", "senha-forte")).ok).toBe(false);
  });
  it("transfer stores a new hash, keeps source user id, later logins are local", async () => {
    let calls = 0;
    const { auth, store } = setup({ sourceVerifier: async (e, p) => { calls++; return { ok: p === "senha-origem", sourceUserId: "uuid-1" }; } });
    expect((await auth.login("t@x.com", "errada-xx")).ok).toBe(false);
    const r = await auth.login("t@x.com", "senha-origem");
    expect(r.userId).toBe("uuid-1");
    const u = await store.getUserById("uuid-1");
    expect(u.source).toBe("transferred");
    expect(u.password_hash).not.toContain("senha-origem");
    await auth.login("t@x.com", "senha-origem");
    expect(calls).toBe(2);
  });
  it("a concurrent recovery cannot be overwritten by a legacy password transfer", async () => {
    let store;
    const s = setup({ sourceVerifier: async () => {
      const recovery = await store.getRecovery("recovery");
      expect(recovery).toBeTruthy();
      await store.completeRecovery("recovery", await hashPassword("nova-senha-1"), 1_000_000);
      return { ok: true, sourceUserId: "mirror-1" };
    }});
    store=s.store;
    await store.insertUser({ id:"mirror-1", email:"t@x.com", password_hash:null, source:"mirrored" });
    await store.insertRecovery({id:"recovery",user_id:"mirror-1",expires_at:2_000_000,used_at:null});
    expect((await s.auth.login("t@x.com","senha-origem")).ok).toBe(false);
    expect(await verifyPassword("nova-senha-1",(await store.getUserById("mirror-1")).password_hash)).toBe(true);
    expect(store.sessions.size).toBe(0);
  });
  it("recovery is single-use, no enumeration, revokes sessions", async () => {
    const { auth } = setup();
    expect(await auth.requestRecovery("nao@existe.com")).toEqual({ ok: true });
    await auth.register("a@x.com", "senha-forte");
    const s = await auth.login("a@x.com", "senha-forte");
    const { _deliver } = await auth.requestRecovery("a@x.com");
    expect((await auth.completeRecovery(_deliver.token, "nova-senha-1")).ok).toBe(true);
    expect((await auth.completeRecovery(_deliver.token, "outra-senha")).ok).toBe(false);
    expect(await auth.authenticate(s.token)).toBeNull();
    expect((await auth.login("a@x.com", "nova-senha-1")).ok).toBe(true);
  });
  it("csrf requires allowed origin and session-bound token", async () => {
    const base = { method: "POST", secret: SECRET, allowedOrigins: ["https://staging.x"], sessionId: "sid" };
    const tok = await csrfFor(SECRET, "sid");
    expect(await checkCsrf({ ...base, origin: "https://evil.x", headerToken: tok, cookieToken: tok })).toBe(false);
    expect(await checkCsrf({ ...base, origin: "https://staging.x", headerToken: "a", cookieToken: "a" })).toBe(false);
    expect(await checkCsrf({ ...base, origin: "https://staging.x", headerToken: tok, cookieToken: tok })).toBe(true);
  });
  it("tenant isolation: owner, reseller ancestor, admin; not siblings", async () => {
    const { store } = setup();
    await store.insertUser({ id: "rev", email: "r" }); await store.insertUser({ id: "sub", email: "s", parent_id: "rev" });
    await store.insertUser({ id: "cli", email: "c", parent_id: "sub" }); await store.insertUser({ id: "outro", email: "o" });
    const reseller = { user: { id: "rev" }, roles: ["reseller"] };
    expect(await canAccess(store, reseller, "cli")).toBe(true);
    expect(await canAccess(store, reseller, "outro")).toBe(false);
    expect(await canAccess(store, { user: { id: "cli" }, roles: ["user"] }, "sub")).toBe(false);
    expect(await canAccess(store, { user: { id: "x" }, roles: ["admin"] }, "outro")).toBe(true);
  });
  it("rejects origin identity mismatch instead of changing the mirrored account password", async () => {
    const { auth, store } = setup({ sourceVerifier: async () => ({ ok: true, sourceUserId: "other-id" }) });
    await store.insertUser({ id: "mirror-id", email: "a@x.com", password_hash: null });
    expect((await auth.login("a@x.com", "senha-origem")).ok).toBe(false);
    expect((await store.getUserById("mirror-id")).password_hash).toBeNull();
    expect(store.sessions.size).toBe(0);
  });
  it("disabled accounts never authenticate or transfer", async () => {
    let calls = 0;
    const { auth, store } = setup({ sourceVerifier: async () => { calls++; return { ok: true, sourceUserId: "blocked" }; } });
    await store.insertUser({ id: "blocked", email: "a@x.com", disabled: 1, password_hash: null });
    expect((await auth.login("a@x.com", "senha-origem")).ok).toBe(false);
    expect(calls).toBe(0);
  });
  it("concurrent renewal cannot create two successors", async () => {
    const { auth, store } = setup();
    await auth.register("a@x.com", "senha-forte");
    const s = await auth.login("a@x.com", "senha-forte");
    const results = await Promise.all([auth.authenticate(s.token, { rotate: true }), auth.authenticate(s.token, { rotate: true })]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(store.sessions.size).toBe(2);
    const winner = results.find(Boolean);
    expect(await auth.authenticate(winner.rotated.token)).toBeNull(); // detected replay revokes family
  });
  it("renewal retains original seven-day absolute expiry", async () => {
    const { auth, clock, store } = setup();
    await auth.register("a@x.com", "senha-forte");
    let s = await auth.login("a@x.com", "senha-forte");
    const expires = [...store.sessions.values()][0].expires_at;
    for (let elapsed = 0; elapsed < SESSION_ABSOLUTE_MS - 10 * 60 * 1000; elapsed += 10 * 60 * 1000) {
      clock.adv(10 * 60 * 1000);
      s = (await auth.authenticate(s.token, { rotate: true })).rotated;
    }
    expect((await store.getSession(s.sessionId)).expires_at).toBe(expires);
    clock.adv(10 * 60 * 1000);
    expect(await auth.authenticate(s.token)).toBeNull();
  });
  it("sub-reseller accesses descendants but not siblings; customer cannot access parent", async () => {
    const { store } = setup();
    await store.insertUser({ id: "sub", email: "s" });
    await store.insertUser({ id: "client", email: "c", parent_id: "sub" });
    await store.insertUser({ id: "sibling", email: "o" });
    const sub = { user: { id: "sub" }, roles: ["sub_reseller"] };
    expect(await canAccess(store, sub, "client")).toBe(true);
    expect(await canAccess(store, sub, "sibling")).toBe(false);
    expect(await canAccess(store, { user: { id: "client" }, roles: ["customer"] }, "sub")).toBe(false);
  });
  it("bounds untrusted passwords and corrupted work factors", async () => {
    const { auth } = setup();
    expect((await auth.login("a@x.com", { length: 10 })).ok).toBe(false);
    expect((await auth.register("a@x.com", "x".repeat(1025))).ok).toBe(false);
    const hash = await hashPassword("senha-forte", 1000);
    expect(await verifyPassword("senha-forte", hash.replace("$1000$", "$999999999$"))).toBe(false);
  });
});

describe("recovery hardening",()=>{
 it("does not issue recovery links for disabled or non-allowlisted users",async()=>{
  const {auth,store}=setup({allowedEmails:["blocked@example.test","allowed@example.test"]});
  await store.insertUser({id:"blocked",email:"blocked@example.test",disabled:1});
  await store.insertUser({id:"other",email:"other@example.test",disabled:0});
  expect(await auth.requestRecovery("blocked@example.test")).toEqual({ok:true});
  expect(await auth.requestRecovery("other@example.test")).toEqual({ok:true});
 });
 it("invalidates every previously issued recovery link on password reset",async()=>{
  const {auth}=setup();
  await auth.register("a@example.test","synthetic-password");
  const one=await auth.requestRecovery("a@example.test"),two=await auth.requestRecovery("a@example.test");
  expect((await auth.completeRecovery(one._deliver.token,"synthetic-password-new")).ok).toBe(true);
  expect((await auth.completeRecovery(two._deliver.token,"synthetic-password-other")).ok).toBe(false);
 });
});
