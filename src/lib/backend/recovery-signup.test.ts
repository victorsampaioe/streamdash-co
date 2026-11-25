import { describe, expect, it } from "vitest";
import { completeCloudflareRecovery, readFragmentToken, requestCloudflareSignup } from "./cloudflare-client";

const ok = () => new Response("{}", { status: 200 });

describe("Cloudflare recovery and signup client", () => {
  it("accepts only well-formed fragment tokens", () => {
    expect(readFragmentToken("#token=" + "a".repeat(43))).toBe("a".repeat(43));
    expect(readFragmentToken("#token=short")).toBeNull();
    expect(readFragmentToken("#token=" + "a".repeat(40) + "<x>")).toBeNull();
  });
  it("refuses to post a malformed recovery token", async () => {
    let called = false;
    await expect(completeCloudflareRecovery("/cf-api", "bad", "secret123", async () => { called = true; return ok(); })).rejects.toThrow();
    expect(called).toBe(false);
  });
  it("signup request sends only the normalized e-mail, same-origin", async () => {
    let seen: { url: string; body: string; cred: string | undefined } | null = null;
    await requestCloudflareSignup("/cf-api", " User@Mail.COM ", async (url, init) => {
      seen = { url: String(url), body: String(init?.body), cred: init?.credentials as string | undefined }; return ok();
    });
    expect(seen).toEqual({ url: "/cf-api/auth/signup/request", body: '{"email":"user@mail.com"}', cred: "same-origin" });
  });
});
