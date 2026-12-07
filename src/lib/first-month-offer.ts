/**
 * Welcome offer: the first month of the monthly plan costs R$ 15 for accounts
 * created since the launch date that never paid a subscription. Every later month uses the regular price.
 * The server decides eligibility (first-month-offer.server.ts); these numbers
 * are only for display and for the server price resolver.
 */
export const FIRST_MONTH_OFFER = {
  priceCents: 1500,
  regularCents: 2500,
  /** Only accounts created from this moment on (07/12/2026, 00:00 Brasília) get the offer. */
  signupsFrom: "2026-12-07T03:00:00.000Z",
} as const;

export function isNewSignup(createdAt: string | null | undefined): boolean {
  const created = Date.parse(createdAt ?? "");
  return Number.isFinite(created) && created >= Date.parse(FIRST_MONTH_OFFER.signupsFrom);
}

/** Plans whose approved payment means the customer already had a paid month. */
export const PAID_SUBSCRIPTION_PLANS = ["monthly", "quarterly", "yearly"] as const;

export function isFirstMonthEligibleFromPayments(
  payments: Array<{ status: string; plan: string | null; payment_type: string | null }>,
): boolean {
  return !payments.some(
    (p) =>
      p.status === "approved" &&
      (p.payment_type === null || p.payment_type === "subscription") &&
      (PAID_SUBSCRIPTION_PLANS as readonly string[]).includes(p.plan ?? ""),
  );
}
