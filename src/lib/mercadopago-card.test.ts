import { describe, expect, it } from "vitest";
import { buildCardPreference, safeReturnPath, CARD_MAX_INSTALLMENTS } from "./mercadopago-card";
import { validatePixCharge } from "./pix-validation";

const base = {
  paymentId: "6f1c2c1e-3b0a-4f7d-9a51-1b2c3d4e5f60",
  amountCents: 2500,
  description: "StreamMonitor — Plano Mensal",
  payerEmail: "cliente@example.com",
  siteUrl: "https://streammonitor.site",
  returnPath: "/app/subscription" as const,
  expiresAt: "2026-12-07T05:00:00.000Z",
};

describe("card checkout preference", () => {
  it("charges the server-resolved amount in BRL and links back to the internal payment", () => {
    const pref = buildCardPreference(base);
    expect(pref.items).toEqual([
      {
        id: base.paymentId,
        title: base.description,
        quantity: 1,
        unit_price: 25,
        currency_id: "BRL",
      },
    ]);
    expect(pref.external_reference).toBe(base.paymentId);
    expect(pref.notification_url).toBe(
      "https://streammonitor.site/api/public/webhooks/mercadopago",
    );
    expect(pref.back_urls.success).toBe(
      `https://streammonitor.site/app/subscription?pagamento=${base.paymentId}`,
    );
  });

  it("only offers card / balance, decides immediately and expires", () => {
    const pref = buildCardPreference(base);
    expect(pref.binary_mode).toBe(true);
    expect(pref.payment_methods.excluded_payment_types.map((t) => t.id).sort()).toEqual([
      "atm",
      "bank_transfer",
      "ticket",
    ]);
    expect(pref.payment_methods.installments).toBe(CARD_MAX_INSTALLMENTS);
    expect(pref.expires).toBe(true);
    expect(pref.expiration_date_to).toBe(base.expiresAt);
  });

  it("converts cents without floating point drift", () => {
    expect(buildCardPreference({ ...base, amountCents: 1299 }).items[0].unit_price).toBe(12.99);
    expect(buildCardPreference({ ...base, amountCents: 5000 }).items[0].unit_price).toBe(50);
  });

  it("only returns to known panel pages", () => {
    expect(safeReturnPath("/app/store")).toBe("/app/store");
    expect(safeReturnPath("https://evil.example")).toBe("/app/subscription");
    expect(safeReturnPath("//evil.example")).toBe("/app/subscription");
    expect(safeReturnPath(null)).toBe("/app/subscription");
  });

  it("a card payment is accepted by the shared validator only with matching reference and amount", () => {
    const row = { id: base.paymentId, amount_cents: 2500, provider_payment_id: null };
    expect(() =>
      validatePixCharge(
        { id: 123, external_reference: base.paymentId, transaction_amount: 25 },
        row,
      ),
    ).not.toThrow();
    expect(() =>
      validatePixCharge(
        { id: 123, external_reference: base.paymentId, transaction_amount: 0.01 },
        row,
      ),
    ).toThrow();
    expect(() =>
      validatePixCharge({ id: 123, external_reference: "other", transaction_amount: 25 }, row),
    ).toThrow();
  });
});
