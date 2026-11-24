import { describe, expect, it } from "vitest";
import { resolveBackendConfig } from "./mode";

describe("backend mode (rollback = legacy)", () => {
  it("defaults to the legacy backend when nothing is configured", () => {
    expect(resolveBackendConfig({})).toEqual({ mode: "legacy", apiBase: null });
  });
  it("enables Cloudflare only with an explicit mode and same-origin API path", () => {
    expect(resolveBackendConfig({ VITE_BACKEND_MODE: "cloudflare", VITE_CLOUDFLARE_API_BASE: "/cf-api" }))
      .toEqual({ mode: "cloudflare", apiBase: "/cf-api" });
  });
  it("falls back to legacy for cross-origin or malformed API bases", () => {
    for (const base of ["https://evil.example/cf", "//evil.example", "/cf-api/", "/../x", "", undefined])
      expect(resolveBackendConfig({ VITE_BACKEND_MODE: "cloudflare", VITE_CLOUDFLARE_API_BASE: base }).mode).toBe("legacy");
  });
  it("rolls back to legacy as soon as the mode flag is removed or changed", () => {
    expect(resolveBackendConfig({ VITE_CLOUDFLARE_API_BASE: "/cf-api" }).mode).toBe("legacy");
    expect(resolveBackendConfig({ VITE_BACKEND_MODE: "CLOUDFLARE", VITE_CLOUDFLARE_API_BASE: "/cf-api" }).mode).toBe("legacy");
  });
});
