import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { d1Store } from "./d1-store.mjs";
import { createAuth, verifyPassword, SESSION_ABSOLUTE_MS } from "./auth-core.mjs";

describe("isolated D1 authentication and real Worker HTTP flow", () => {
  let mf, db, store, auth;
  const secret = "synthetic-test-only-secret-".repeat(3);
  beforeAll(async () => {
    mf = new Miniflare({ modules: true, scriptPath: new URL("./worker.mjs", import.meta.url).pathname,
      d1Databases: { AUTH_DB: "isolated-auth-test" },
      bindings: { AUTH_SECRET: secret, AUTH_STAGING_ENABLED: "true", ALLOWED_ORIGINS: "https://auth.test", STAGING_ALLOWED_EMAILS: "http@example.test,d1@example.test,reset@example.test,rollback@example.test" } });
    db = await mf.getD1Database("AUTH_DB");
    const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
    for (const sql of schema.replace(/--[^\n]*/g, "").split(";").filter(x => x.trim())) await db.prepare(sql).run();
    store = d1Store(db);
    auth = createAuth({ store, secret });
  });
  afterAll(async () => { await mf?.dispose(); });

  it("D1 concurrent rotation inserts at most one successor and revokes a replayed family", async () => {
    const user = await auth.register("d1@example.test", "synthetic-password");
    const login = await auth.login("d1@example.test", "synthetic-password");
    const results = await Promise.all([auth.authenticate(login.token, { rotate: true }), auth.authenticate(login.token, { rotate: true })]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const count = await db.prepare("SELECT count(*) n FROM auth_sessions WHERE user_id=?").bind(user.userId).first();
    expect(count.n).toBe(2);
    const winner = results.find(Boolean);
    expect(await auth.authenticate(winner.rotated.token)).toBeNull();
    const expiries = await db.prepare("SELECT min(expires_at) lo,max(expires_at) hi FROM auth_sessions WHERE user_id=?").bind(user.userId).first();
    expect(expiries.lo).toBe(expiries.hi);
  });

  it("D1 reset token is consumed once with password and session revocation in the same transaction", async () => {
    await auth.register("reset@example.test", "synthetic-password");
    const login = await auth.login("reset@example.test", "synthetic-password");
    const recovery = await auth.requestRecovery("reset@example.test");
    const result = await Promise.all([
      auth.completeRecovery(recovery._deliver.token, "synthetic-new-password-a"),
      auth.completeRecovery(recovery._deliver.token, "synthetic-new-password-b"),
    ]);
    expect(result.filter(x => x.ok)).toHaveLength(1);
    const user = await store.getUserByEmail("reset@example.test");
    const winner = result[0].ok ? "synthetic-new-password-a" : "synthetic-new-password-b";
    expect(await verifyPassword(winner, user.password_hash)).toBe(true);
    expect(await auth.authenticate(login.token)).toBeNull();
  });

  it("D1 rollback retains password, sessions and token when reset consumption fails", async () => {
    await auth.register("rollback@example.test", "synthetic-password");
    const login = await auth.login("rollback@example.test", "synthetic-password");
    const recovery = await auth.requestRecovery("rollback@example.test");
    // Inject a DB failure after the first two statements, to prove the batch is transactional.
    await db.prepare("CREATE TRIGGER fail_test_recovery BEFORE UPDATE ON auth_recovery_tokens BEGIN SELECT RAISE(ABORT,'synthetic_failure'); END").run();
    try {
      await expect(auth.completeRecovery(recovery._deliver.token, "synthetic-new-password")).rejects.toThrow();
      expect(await verifyPassword("synthetic-password", (await store.getUserByEmail("rollback@example.test")).password_hash)).toBe(true);
      expect(await auth.authenticate(login.token)).not.toBeNull();
    } finally { await db.prepare("DROP TRIGGER fail_test_recovery").run(); }
    expect((await auth.completeRecovery(recovery._deliver.token, "synthetic-new-password")).ok).toBe(true);
  });

  it("HTTP login, account readback, bound CSRF refresh, logout-all; no source calls", async () => {
    await auth.register("http@example.test", "synthetic-password", ["sub_reseller"]);
    const csrfResponse = await mf.dispatchFetch("https://auth.test/auth/csrf");
    const preCsrf = (await csrfResponse.json()).csrf;
    const login = await mf.dispatchFetch("https://auth.test/auth/login", { method: "POST", headers: {
      "content-type": "application/json", origin: "https://auth.test", "x-csrf-token": preCsrf,
      cookie: `__Host-sm_csrf=${preCsrf}`,
    }, body: JSON.stringify({ email: "http@example.test", password: "synthetic-password" }) });
    expect(login.status).toBe(200);
    const cookies = login.headers.getSetCookie().map(x => x.split(";")[0]);
    expect(cookies).toHaveLength(2);
    let cookie = cookies.join("; ");
    const me = await mf.dispatchFetch("https://auth.test/auth/me", { headers: { cookie } });
    expect(await me.json()).toMatchObject({ user: { email: "http@example.test" }, roles: ["sub_reseller"] });
    const bound = await mf.dispatchFetch("https://auth.test/auth/csrf", { headers: { cookie } });
    const csrf = (await bound.json()).csrf;
    const headers = { "content-type": "application/json", origin: "https://auth.test", cookie, "x-csrf-token": csrf };
    const refresh = await mf.dispatchFetch("https://auth.test/auth/refresh", { method: "POST", headers, body: "{}" });
    expect(refresh.status).toBe(200);
    cookie = refresh.headers.getSetCookie().map(x => x.split(";")[0]).join("; ");
    const nextCsrf = (await refresh.json()).csrf;
    const logout = await mf.dispatchFetch("https://auth.test/auth/logout-all", { method: "POST", headers: { ...headers, cookie, "x-csrf-token": nextCsrf }, body: "{}" });
    expect(logout.status).toBe(200);
    expect((await mf.dispatchFetch("https://auth.test/auth/me", { headers: { cookie } })).status).toBe(401);
  });

  it("HTTP rejects cross-origin and oversized bodies; unavailable delivery does not claim success", async () => {
    const csrfResponse = await mf.dispatchFetch("https://auth.test/auth/csrf");
    const csrf = (await csrfResponse.json()).csrf;
    const headers = { "content-type": "application/json", origin: "https://auth.test", cookie: `__Host-sm_csrf=${csrf}`, "x-csrf-token": csrf };
    expect((await mf.dispatchFetch("https://auth.test/auth/login", { method: "POST", headers: { ...headers, origin: "https://evil.test" }, body: "{}" })).status).toBe(403);
    expect((await mf.dispatchFetch("https://auth.test/auth/login", { method: "POST", headers, body: "x".repeat(4097) })).status).toBe(413);
    const recovery = await mf.dispatchFetch("https://auth.test/auth/recover", { method: "POST", headers, body: JSON.stringify({ email: "http@example.test" }) });
    expect(recovery.status).toBe(503);
    expect(await recovery.json()).toEqual({ error: "recovery_delivery_not_configured" });
  });

  it("D1 stores reseller, sub-reseller and customer roles separately from identities", async () => {
    const user = await store.getUserByEmail("http@example.test");
    await store.addRole(user.id, "customer");
    await store.addRole(user.id, "reseller");
    expect((await store.getRoles(user.id)).sort()).toEqual(["customer", "reseller", "sub_reseller"]);
    expect(user).not.toHaveProperty("role");
    expect(SESSION_ABSOLUTE_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
describe("D1 multiple recovery links",()=>{
 it("invalidates all outstanding links atomically",async()=>{
  const mf=new Miniflare({modules:true,scriptPath:new URL("./worker.mjs",import.meta.url).pathname,d1Databases:{AUTH_DB:"recovery-links-test"}});
  try{
   const db=await mf.getD1Database("AUTH_DB"),schema=await readFile(new URL("./schema.sql",import.meta.url),"utf8");
   for(const sql of schema.replace(/--[^\n]*/g,"").split(";").filter(x=>x.trim()))await db.prepare(sql).run();
   const auth=createAuth({store:d1Store(db),secret:"synthetic-test-only-secret-".repeat(3)});
   await auth.register("test@example.test","synthetic-password");
   const a=await auth.requestRecovery("test@example.test"),b=await auth.requestRecovery("test@example.test");
   const results=await Promise.all([auth.completeRecovery(a._deliver.token,"synthetic-new-password-a"),auth.completeRecovery(b._deliver.token,"synthetic-new-password-b")]);
   expect(results.filter(x=>x.ok)).toHaveLength(1);
   expect((await db.prepare("SELECT count(*) n FROM auth_recovery_tokens WHERE used_at IS NULL").first()).n).toBe(0);
  }finally{await mf.dispose()}
 });
});
