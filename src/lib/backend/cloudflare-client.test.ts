import { describe, expect, it, vi } from "vitest";
import { CloudflareApiError, cloudflareApi, cloudflareForm, cloudflareLogout, fetchCloudflareSession, cloudflarePasswordLogin, requestCloudflareLoginLink } from "./cloudflare-client";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("Cloudflare panel client", () => {
  it("returns the session user from /auth/me without handling tokens", async () => {
    const f = vi.fn(async () => json(200, { user: { id: "u1", email: "a@b.co" }, roles: ["reseller"] }));
    await expect(fetchCloudflareSession("/cf-api", f as unknown as typeof fetch))
      .resolves.toEqual({ user: { id: "u1", email: "a@b.co" }, roles: ["reseller"] });
    expect(f).toHaveBeenCalledWith("/cf-api/auth/me", expect.objectContaining({ credentials: "same-origin" }));
  });
  it("treats 401 as signed out but throws on transient failures", async () => {
    await expect(fetchCloudflareSession("/cf-api", (async () => json(401, {})) as unknown as typeof fetch)).resolves.toBeNull();
    await expect(fetchCloudflareSession("/cf-api", (async () => json(503, { error: "disabled" })) as unknown as typeof fetch))
      .rejects.toMatchObject({ status: 503, code: "disabled" });
  });
  it("refuses client-supplied tenant identifiers", async () => {
    const f = vi.fn();
    for (const p of ["/servers?owner_id=x", "/credits?user_id=x", "/tree?parent_id=x"])
      await expect(cloudflareApi("/cf-api", p, {}, f as unknown as typeof fetch)).rejects.toBeInstanceOf(CloudflareApiError);
    expect(f).not.toHaveBeenCalled();
  });
  it("refuses path traversal and absolute URLs", async () => {
    for (const p of ["https://evil.example/x", "/../auth", "//evil.example"])
      await expect(cloudflareApi("/cf-api", p)).rejects.toMatchObject({ code: "invalid_path" });
  });
  it("sends the session CSRF token on mutations (logout)", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/auth/csrf") ? json(200, { csrf: "tok" }) : json(200, { ok: true }));
    await cloudflareLogout("/cf-api", f as unknown as typeof fetch);
    const call = f.mock.calls.find((c) => String(c[0]).endsWith("/auth/logout")) as unknown as [string, RequestInit];
    expect((call[1].headers as Record<string, string>)["X-CSRF-Token"]).toBe("tok");
    expect(call[1].method).toBe("POST");
  });
  it("uses multipart bodies without manually overriding their boundary", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/auth/csrf") ? json(200, { csrf: "tok" }) : json(200, { ok: true }));
    const form = new FormData(); form.set("title", "Banner");
    await cloudflareForm("/cf-api", "/v1/vitrine/generations", form, f as unknown as typeof fetch);
    const call = f.mock.calls.find((c) => String(c[0]).endsWith("/generations")) as unknown as [string, RequestInit];
    expect(call[1].body).toBe(form);
    expect((call[1].headers as Record<string, string>)["Content-Type"]).toBeUndefined();
    expect((call[1].headers as Record<string, string>)["X-CSRF-Token"]).toBe("tok");
  });
});

describe("Cloudflare pre-session authentication", () => {
  it("requires a verified session after password login and does not request CSRF before authentication", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/auth/password") ? json(200, { ok: true }) : json(200, { user: { id: "u1" }, roles: [] }));
    await cloudflarePasswordLogin("/cf-api", " ADMIN@example.com ", "synthetic-only", f as unknown as typeof fetch);
    expect(f.mock.calls.map(c=>c[0])).toEqual(["/cf-api/auth/password", "/cf-api/auth/me"]);
    expect(f).toHaveBeenCalledWith("/cf-api/auth/password", expect.objectContaining({method:"POST", credentials:"same-origin", body: JSON.stringify({email:"admin@example.com",password:"synthetic-only"})}));
  });
  it("rejects success without a session", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/auth/password") ? json(200,{ok:true}) : json(401,{}));
    await expect(cloudflarePasswordLogin("/cf-api","a@b.co","synthetic-only",f as unknown as typeof fetch)).rejects.toMatchObject({status:401});
  });
  it("sends a generic email request without session credentials in the payload", async () => {
    const f = vi.fn(async () => json(202,{ok:true}));
    await requestCloudflareLoginLink("/cf-api"," A@B.CO ",f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledWith("/cf-api/auth/request",expect.objectContaining({method:"POST",body:JSON.stringify({email:"a@b.co"})}));
  });
});
