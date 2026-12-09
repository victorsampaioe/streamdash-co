import { createFileRoute } from "@tanstack/react-router";

/**
 * Mercado Pago Pix for the payments worker (app activations, wallet top-ups,
 * TV+ Express, annual DNS). Private service-to-service route: the caller must
 * present the same 96-hex bridge secret the site already uses to call that
 * worker (x-sm-payments-bridge). The merchant token never leaves this server.
 *
 * Orders live in the worker's D1. This route only creates, reads, searches or
 * cancels charges whose external_reference is "smpay:<worker reference>".
 * Creation is idempotent per reference (same value as the provider idempotency
 * key) and recovers a charge created before a timeout by exact reference search.
 */
const REF = /^[A-Za-z0-9_-][A-Za-z0-9:_-]{7,89}$/;
const PREFIX = "smpay:";
const DUMMY_PAYER = "cliente@streammonitor.site";

type Charge = {
  id: number;
  status: string;
  status_detail?: string;
  external_reference?: string;
  transaction_amount?: number;
  transaction_amount_refunded?: number;
  payment_method_id?: string;
  date_of_expiration?: string;
  date_approved?: string | null;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
};

function view(c: Charge) {
  const ref =
    typeof c.external_reference === "string" && c.external_reference.startsWith(PREFIX)
      ? c.external_reference.slice(PREFIX.length)
      : null;
  return {
    id: String(c.id),
    status: String(c.status || ""),
    statusDetail: String(c.status_detail || ""),
    amountCents: Number.isFinite(Number(c.transaction_amount))
      ? Math.round(Number(c.transaction_amount) * 100)
      : null,
    refundedCents: Math.round(Number(c.transaction_amount_refunded || 0) * 100),
    method: String(c.payment_method_id || ""),
    reference: ref,
    approvedAt: c.date_approved ?? null,
  };
}

async function secretMatches(supplied: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: key, error } = await supabaseAdmin.rpc(
    "streammonitor_telegram_activation_bridge_secret",
  );
  if (
    error ||
    typeof key !== "string" ||
    !/^[a-f0-9]{96}$/.test(key) ||
    supplied.length !== key.length
  )
    return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(key)),
    crypto.subtle.digest("SHA-256", enc.encode(supplied)),
  ]);
  const x = new Uint8Array(a),
    y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export const Route = createFileRoute("/api/public/payments/mp")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const json = (v: unknown, status = 200) =>
          Response.json(v, { status, headers: { "cache-control": "no-store" } });
        const raw = await request.text();
        if (raw.length > 2_000) return json({ error: "too_large" }, 413);
        if (!(await secretMatches(request.headers.get("x-sm-payments-bridge") || "")))
          return json({ error: "unauthorized" }, 401);
        let req: {
          action?: string;
          reference?: string;
          amountCents?: number;
          description?: string;
          expiresAt?: string;
          id?: string;
        };
        try {
          req = JSON.parse(raw);
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        const mp = await import("@/lib/mercadopago.server");
        const { validatePixCharge, providerPaymentIdSchema } = await import("@/lib/pix-validation");
        try {
          if (req.action === "ping") return json({ ok: await mp.pingMp() });

          if (req.action === "create") {
            const ref = String(req.reference || "");
            const cents = Number(req.amountCents);
            if (!REF.test(ref) || !Number.isInteger(cents) || cents < 100 || cents > 1_000_000)
              return json({ error: "invalid_payload" }, 400);
            const external = PREFIX + ref;
            const minExpiry = Date.now() + 31 * 60_000;
            const asked = Date.parse(String(req.expiresAt || ""));
            const expiresAt = new Date(
              Number.isFinite(asked) && asked > minExpiry
                ? Math.min(asked, Date.now() + 7 * 86_400_000)
                : minExpiry,
            ).toISOString();
            const existing = await mp.searchMpPaymentsByReference(external);
            if (existing.length > 1) return json({ error: "multiple_charges" }, 409);
            const charge = (
              existing[0]
                ? await mp.fetchMpPayment(existing[0].id)
                : await mp.createMpPixCharge({
                    amountCents: cents,
                    description: String(req.description || "Stream Monitor").slice(0, 120),
                    payerEmail: DUMMY_PAYER,
                    externalReference: external,
                    expiresAt,
                    notificationUrl: "https://pagamentos.streammonitor.site/webhooks/mercadopago",
                  })
            ) as Charge;
            validatePixCharge(charge, {
              id: external,
              amount_cents: cents,
              provider_payment_id: null,
            });
            const tx = charge.point_of_interaction?.transaction_data;
            return json(
              {
                ...view(charge),
                qr: tx?.qr_code ?? null,
                qrBase64: tx?.qr_code_base64 ?? null,
                expiresAt: charge.date_of_expiration ?? expiresAt,
              },
              existing[0] ? 200 : 201,
            );
          }

          if (req.action === "get") {
            const id = providerPaymentIdSchema.parse(String(req.id || ""));
            const charge = (await mp.fetchMpPayment(id)) as Charge;
            // Only charges created by this bridge are visible to the worker.
            if (!String(charge.external_reference || "").startsWith(PREFIX))
              return json({ error: "not_found" }, 404);
            return json(view(charge));
          }

          if (req.action === "search") {
            const ref = String(req.reference || "");
            if (!REF.test(ref)) return json({ error: "invalid_payload" }, 400);
            return json({
              items: (await mp.searchMpPaymentsByReference(PREFIX + ref)).map((c) =>
                view(c as Charge),
              ),
            });
          }

          if (req.action === "cancel") {
            const id = providerPaymentIdSchema.parse(String(req.id || ""));
            const current = (await mp.fetchMpPayment(id)) as Charge;
            if (!String(current.external_reference || "").startsWith(PREFIX))
              return json({ error: "not_found" }, 404);
            if (current.status !== "pending" && current.status !== "in_process")
              return json(view(current));
            return json(view((await mp.cancelMpPayment(id)) as Charge));
          }
          return json({ error: "unknown_action" }, 400);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "error";
          return json({ error: "provider_error", detail: msg.slice(0, 120) }, 502);
        }
      },
    },
  },
});
