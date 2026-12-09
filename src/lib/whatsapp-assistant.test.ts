import { describe, expect, it } from "vitest";
import { dnsView, parseAssistantRequest, raffleEligible } from "./whatsapp-assistant";

const owner = "ce0adb32-7f35-42cb-9605-539d0ef2e2dd";
describe("whatsapp assistant bridge", () => {
  it("accepts only fresh, known actions for a valid owner", () => {
    const now = Date.now();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "account", owner }), now)?.owner).toBe(owner);
    expect(parseAssistantRequest(JSON.stringify({ ts: now - 10 * 60_000, action: "account", owner }), now)).toBeNull();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "delete_all", owner }), now)).toBeNull();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "account", owner: "x" }), now)).toBeNull();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "renew_pix", owner, plan: "lifetime" }), now)).toBeNull();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "renew_pix", owner, plan: "quarterly" }), now)?.plan).toBe("quarterly");
  });
  it("never shows a stale check as current", () => {
    const now = Date.parse("2026-12-09T10:00:00Z");
    const base = { name: "Aura", host: "aura.tv", dns_status: "online", last_latency_ms: 120, interval_seconds: 60, monitoring_paused: false, consecutive_failures: 0 };
    expect(dnsView({ ...base, current_status: "up", last_checked_at: "2026-12-09T09:59:00Z" }, now).status).toBe("online");
    expect(dnsView({ ...base, current_status: "down", last_checked_at: "2026-12-09T09:59:00Z" }, now).status).toBe("offline");
    expect(dnsView({ ...base, current_status: "degraded", last_checked_at: "2026-12-09T09:59:00Z" }, now).status).toBe("instavel");
    const old = dnsView({ ...base, current_status: "up", last_checked_at: "2026-12-08T09:00:00Z" }, now);
    expect(old.status).toBe("sem_dados");
    expect(old.stale).toBe(true);
    expect(dnsView({ ...base, current_status: "up", monitoring_paused: true, last_checked_at: "2026-12-09T09:59:00Z" }, now).status).toBe("pausado");
  });
  it("raffle eligibility matches the raffle service", () => {
    const now = Date.now();
    expect(raffleEligible([{ plan: "monthly", status: "active", expires_at: new Date(now + 1e6).toISOString() }], false, 0, now)).toBe(true);
    expect(raffleEligible([{ plan: "monthly", status: "active", expires_at: new Date(now - 1e6).toISOString() }], false, 0, now)).toBe(false);
    expect(raffleEligible([], true, 3, now)).toBe(true);
    expect(raffleEligible([], true, 0, now)).toBe(false);
  });
});

describe("wallet topup request", () => {
  it("requires a valid amount and request id", () => {
    const now = Date.now();
    const rid = "11111111-2222-4333-8444-555555555555";
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "wallet_topup", owner, amountCents: 5000, requestId: rid }), now)?.amountCents).toBe(5000);
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "wallet_topup", owner, amountCents: 50, requestId: rid }), now)).toBeNull();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "wallet_topup", owner, amountCents: 5000 }), now)).toBeNull();
    expect(parseAssistantRequest(JSON.stringify({ ts: now, action: "activation_create", owner, appId: "1704894303347x184932924313636160", identifier: "00:1A:2B:3C:4D:5E", method: "wallet", expectedCents: 1299, requestId: rid }), now)?.method).toBe("wallet");
  });
});
