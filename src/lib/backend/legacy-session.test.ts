import { describe, expect, it } from "vitest";
import { legacyBearerHeaders, subscribeAuthEvents } from "./legacy-session";

const cf = { mode: "cloudflare" as const, apiBase: "/cf-api" };

describe("legacy session bridge", () => {
  it("never attaches a legacy bearer token in Cloudflare mode", async () => {
    expect(await legacyBearerHeaders(cf)).toEqual({});
  });
  it("does not subscribe to legacy auth events in Cloudflare mode", () => {
    let called = false;
    const off = subscribeAuthEvents(() => { called = true; }, cf);
    off();
    expect(called).toBe(false);
  });
});
