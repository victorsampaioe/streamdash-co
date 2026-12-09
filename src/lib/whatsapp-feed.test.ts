import { describe, expect, it } from "vitest";
import { daysUntilBr, expiringReminders, parseFeedRequest } from "./whatsapp-feed";

const now = Date.parse("2026-12-09T13:00:00Z"); // 10:00 em Brasília

describe("whatsapp feed helpers", () => {
  it("counts calendar days in Brasília", () => {
    expect(daysUntilBr(Date.parse("2026-12-10T02:00:00Z"), now)).toBe(0); // 23:00 de hoje em Brasília
    expect(daysUntilBr(Date.parse("2026-12-10T04:00:00Z"), now)).toBe(1);
    expect(daysUntilBr(Date.parse("2026-12-12T15:00:00Z"), now)).toBe(3);
    expect(daysUntilBr(Date.parse("2026-12-08T15:00:00Z"), now)).toBe(-1);
  });

  it("reminds paid plans only, at 3/1/0 days and the day after", () => {
    const rows = [
      { id: "a", user_id: "u1", plan: "monthly", status: "active", expires_at: "2026-12-12T15:00:00Z" },
      { id: "b", user_id: "u2", plan: "trial", status: "trial", expires_at: "2026-12-12T15:00:00Z" },
      { id: "c", user_id: "u3", plan: "monthly", status: "active", expires_at: "2026-12-14T15:00:00Z" },
      { id: "d", user_id: "u4", plan: "monthly", status: "expired", expires_at: "2026-12-08T15:00:00Z" },
    ];
    expect(expiringReminders(rows, now).map((r) => [r.owner_id, r.days])).toEqual([["u1", 3], ["u4", -1]]);
  });

  it("rejects stale or malformed requests", () => {
    const ok = JSON.stringify({ ts: now, since: "2026-12-09T12:58:00Z", alertOwners: ["0354498b-567c-4267-9793-0608711c86bc", "x"], reminderOwners: [] });
    expect(parseFeedRequest(ok, now)?.alertOwners).toEqual(["0354498b-567c-4267-9793-0608711c86bc"]);
    expect(parseFeedRequest(JSON.stringify({ ts: now - 10 * 60_000, since: "2026-12-09T12:58:00Z" }), now)).toBeNull();
    expect(parseFeedRequest("{", now)).toBeNull();
  });
});
