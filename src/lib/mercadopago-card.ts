// Card checkout (Mercado Pago Checkout Pro). Pure helpers, safe to unit test.
// The card payment is confirmed by the same path as Pix: the webhook and the
// status polling call syncMpPayment, which validates provider ID, internal
// reference and amount before finalize_approved_payment applies anything.

export const CARD_RETURN_PATHS = [
  "/app/subscription",
  "/app/store",
  "/app/api-integrations",
  "/app",
] as const;
export type CardReturnPath = (typeof CARD_RETURN_PATHS)[number];

/** Card charges stay open for 2 hours, enough to finish the Mercado Pago checkout. */
export const CARD_CHECKOUT_TTL_MS = 2 * 60 * 60 * 1000;
export const CARD_MAX_INSTALLMENTS = 12;

export function safeReturnPath(path: string | null | undefined): CardReturnPath {
  return (CARD_RETURN_PATHS as readonly string[]).includes(path ?? "")
    ? (path as CardReturnPath)
    : "/app/subscription";
}

/** Checkout Pro preference limited to card payments and the Mercado Pago balance. */
export function buildCardPreference(params: {
  paymentId: string;
  amountCents: number;
  description: string;
  payerEmail: string;
  siteUrl: string;
  returnPath: CardReturnPath;
  expiresAt: string;
}) {
  const back = `${params.siteUrl}${params.returnPath}?pagamento=${encodeURIComponent(params.paymentId)}`;
  return {
    items: [
      {
        id: params.paymentId,
        title: params.description,
        quantity: 1,
        unit_price: Number((params.amountCents / 100).toFixed(2)),
        currency_id: "BRL",
      },
    ],
    payer: { email: params.payerEmail },
    external_reference: params.paymentId,
    notification_url: `${params.siteUrl}/api/public/webhooks/mercadopago`,
    back_urls: { success: back, pending: back, failure: back },
    auto_return: "approved",
    // Approve or reject immediately, so access is never left in manual review.
    binary_mode: true,
    statement_descriptor: "STREAMMONITOR",
    payment_methods: {
      excluded_payment_types: [{ id: "ticket" }, { id: "bank_transfer" }, { id: "atm" }],
      installments: CARD_MAX_INSTALLMENTS,
    },
    expires: true,
    expiration_date_to: params.expiresAt,
  };
}
