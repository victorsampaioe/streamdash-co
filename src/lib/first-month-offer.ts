import { MONTHLY_PRICE_CENTS } from "./payments";

/**
 * Monthly plan costs R$ 15 for every customer, including renewals.
 * Signup eligibility is retained only for the welcome/onboarding flow.
 * The server decides eligibility (first-month-offer.server.ts); these numbers
 * are only for display and for the server price resolver.
 */
export const FIRST_MONTH_OFFER = {
  priceCents: MONTHLY_PRICE_CENTS,
  regularCents: MONTHLY_PRICE_CENTS,
  /** Only accounts created from this moment on (07/12/2026, 00:00 Brasília) enter this welcome flow. */
  signupsFrom: "2026-12-07T03:00:00.000Z",
} as const;

/**
 * Parses Postgres/Supabase timestamps in every browser. Safari (all iOS
 * browsers) rejects ISO strings with more than 3 fractional digits, such as
 * "2026-12-07T13:10:07.609872+00:00", and a space instead of "T".
 */
export function parseDbTimestamp(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  const normalized = value
    .trim()
    .replace(" ", "T")
    .replace(/(\.\d{3})\d+/, "$1")
    .replace(/([+-]\d{2})$/, "$1:00");
  return Date.parse(normalized);
}

export function isNewSignup(createdAt: string | null | undefined): boolean {
  const created = parseDbTimestamp(createdAt);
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
