import { describe, expect, it } from "vitest";
import { PLANS, effectivePriceCents } from "./payments";
import { FIRST_MONTH_OFFER, isFirstMonthEligibleFromPayments, isNewSignup, parseDbTimestamp } from "./first-month-offer";

describe("first month offer", () => {
  it("costs R$ 15 for new and returning customers", () => {
    expect(FIRST_MONTH_OFFER.priceCents).toBe(1500);
    expect(FIRST_MONTH_OFFER.regularCents).toBe(1500);
    const monthly = PLANS.find(p => p.id === "monthly")!;
    expect(effectivePriceCents(monthly)).toBe(1500);
    expect(effectivePriceCents(monthly, Date.parse("2027-06-01"))).toBe(1500);
  });

  it("only counts accounts created since the launch", () => {
    expect(isNewSignup("2026-12-07T03:00:00.000Z")).toBe(true);
    expect(isNewSignup("2026-12-08T15:00:00Z")).toBe(true);
    expect(isNewSignup("2026-12-07T02:59:59Z")).toBe(false);
    expect(isNewSignup("2026-07-04T00:00:00Z")).toBe(false);
    expect(isNewSignup(null)).toBe(false);
    expect(isNewSignup("not a date")).toBe(false);
  });

  it("is lost after any approved subscription payment", () => {
    expect(isFirstMonthEligibleFromPayments([])).toBe(true);
    expect(isFirstMonthEligibleFromPayments([{ status: "approved", plan: "monthly", payment_type: "subscription" }])).toBe(false);
    expect(isFirstMonthEligibleFromPayments([{ status: "approved", plan: "yearly", payment_type: null }])).toBe(false);
  });

  it("ignores pending payments, credits, store and API purchases", () => {
    expect(isFirstMonthEligibleFromPayments([{ status: "pending", plan: "monthly", payment_type: "subscription" }])).toBe(true);
    expect(isFirstMonthEligibleFromPayments([{ status: "approved", plan: "credits_10", payment_type: "subscription" }])).toBe(true);
    expect(isFirstMonthEligibleFromPayments([{ status: "approved", plan: "monthly", payment_type: "store" }])).toBe(true);
  });

  it("normalizes database timestamps that Safari cannot parse", () => {
    const expected = Date.parse("2026-12-07T13:10:07.609Z");
    expect(parseDbTimestamp("2026-12-07T13:10:07.609872+00:00")).toBe(expected);
    expect(parseDbTimestamp("2026-12-07 13:10:07.609872+00")).toBe(expected);
    expect(parseDbTimestamp("2026-12-07T13:10:07.609Z")).toBe(expected);
    expect(isNewSignup("2026-12-07T13:10:07.609872+00:00")).toBe(true);
    expect(isNewSignup("2026-12-07 13:10:07.609872+00")).toBe(true);
  });
});
