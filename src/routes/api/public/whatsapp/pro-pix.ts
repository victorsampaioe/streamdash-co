import { createFileRoute } from "@tanstack/react-router";

/**
 * Mercado Pago Pix for WhatsApp IA PRO (additional monthly subscription).
 * Called only by the WhatsApp IA PRO worker, signed with the same ECDSA P-256
 * bridge key as the WhatsApp assistant; 5-minute replay window.
 * The merchant token never leaves this server. Orders live in the worker's D1;
 * this route only creates the charge and reports a provider-validated status.
 * external_reference = "wapro:<orderId>" (also the idempotency key), so the
 * subscription webhook ignores these charges.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/public/whatsapp/pro-pix")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 2_000) return new Response("Payload too large", { status: 413 });
        const { checkWhatsappBridgeSignature } = await import("@/lib/whatsapp-bridge-auth.server");
        const auth = await checkWhatsappBridgeSignature(raw, request.headers.get("x-wa-signature"));
        if (auth !== "ok") return new Response("wapro_forbidden:" + auth, { status: 403 });
        let req: {
          ts?: number;
          action?: string;
          orderId?: string;
          owner?: string;
          amountCents?: number;
          paymentId?: string | null;
        };
        try {
          req = JSON.parse(raw);
        } catch {
          return new Response("Invalid payload", { status: 400 });
        }
        if (!Number.isFinite(req.ts) || Math.abs(Date.now() - Number(req.ts)) > 300_000)
          return new Response("Expired", { status: 400 });
        if (
          !UUID.test(req.orderId || "") ||
          !Number.isInteger(req.amountCents) ||
          req.amountCents! < 100 ||
          req.amountCents! > 100_000
        )
          return new Response("Invalid payload", { status: 400 });
        const reference = "wapro:" + req.orderId;
        const json = (v: unknown, status = 200) =>
          Response.json(v, { status, headers: { "cache-control": "no-store" } });
        const mp = await import("@/lib/mercadopago.server");
        const { validatePixCharge } = await import("@/lib/pix-validation");

        if (req.action === "create") {
          if (!UUID.test(req.owner || "")) return new Response("Invalid payload", { status: 400 });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: profile } = await supabaseAdmin
            .from("profiles")
            .select("email")
            .eq("id", req.owner!)
            .maybeSingle();
          const email =
            typeof profile?.email === "string" && profile.email.includes("@")
              ? profile.email
              : "cliente@streammonitor.site";
          // A previous attempt may have created the charge before timing out.
          const existing = await mp.findMpPaymentByReference(reference).catch(() => null);
          const charge = existing
            ? await mp.fetchMpPayment(existing)
            : await mp.createMpPixCharge({
                amountCents: req.amountCents!,
                description: "Stream Monitor WhatsApp IA PRO (30 dias)",
                payerEmail: email,
                externalReference: reference,
                expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
                notificationUrl: "https://streammonitor.site/api/public/webhooks/mercadopago",
              });
          validatePixCharge(charge, {
            id: reference,
            amount_cents: req.amountCents!,
            provider_payment_id: null,
          });
          const tx = charge.point_of_interaction?.transaction_data;
          return json(
            {
              paymentId: String(charge.id),
              status: mp.mapMpStatus(charge.status),
              pix: tx?.qr_code ?? null,
              qrImage: tx?.qr_code_base64 ?? null,
              expiresAt: charge.date_of_expiration ?? null,
            },
            201,
          );
        }

        if (req.action === "status") {
          const paymentId =
            req.paymentId && /^\d{1,30}$/.test(req.paymentId)
              ? req.paymentId
              : await mp.findMpPaymentByReference(reference);
          if (!paymentId) return json({ status: "not_found" });
          const charge = await mp.fetchMpPayment(paymentId);
          try {
            validatePixCharge(charge, {
              id: reference,
              amount_cents: req.amountCents!,
              provider_payment_id: req.paymentId ?? null,
            });
          } catch (e) {
            return json({
              status: "mismatch",
              paymentId: String(charge.id),
              reason: e instanceof Error ? e.message : "invalid",
            });
          }
          return json({
            status: mp.mapMpStatus(charge.status),
            paymentId: String(charge.id),
            validated: true,
          });
        }
        return new Response("Unknown action", { status: 400 });
      },
    },
  },
});
