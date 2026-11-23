import { describe, it, expect } from "vitest";
import { createAuth, canAccess, checkCsrf, csrfFor, hashPassword, verifyPassword, SESSION_IDLE_MS, LOCK_MAX_FAILURES } from "./auth-core.mjs";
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
});
