import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getPaymentStatus } from "@/lib/mercadopago.functions";
import { trackMetaPurchase } from "@/lib/meta-pixel";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * After the Mercado Pago card checkout redirects back with ?pagamento=<id>,
 * confirms the payment through the authenticated status lookup (never the
 * URL) and runs the same success handler as the Pix dialog.
 */
export function CardReturnWatcher({ onPaid }: { onPaid: () => Promise<void> }) {
  const getStatus = useServerFn(getPaymentStatus);
  const started = useRef(false);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  const getStatusRef = useRef(getStatus);
  getStatusRef.current = getStatus;

  useEffect(() => {
    if (started.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const paymentId = url.searchParams.get("pagamento");
    if (!paymentId || !UUID.test(paymentId)) return;
    started.current = true;
    // Keep the URL clean so a reload does not repeat the check.
    for (const key of [
      "pagamento",
      "collection_id",
      "collection_status",
      "payment_id",
      "status",
      "external_reference",
      "payment_type",
      "merchant_order_id",
      "preference_id",
      "site_id",
      "processing_mode",
      "merchant_account_id",
    ]) {
      url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);

    const toastId = toast.loading("Confirmando seu pagamento com cartão…");
    (async () => {
      for (let attempt = 0; attempt < 24; attempt++) {
        try {
          const row = await getStatusRef.current({ data: { paymentId } });
          if (row?.status === "approved") {
            toast.success("Pagamento com cartão confirmado!", { id: toastId });
            if (
              typeof row.amount_cents === "number" &&
              row.currency === "BRL" &&
              row.amount_cents > 0
            ) {
              void trackMetaPurchase(row.id, row.amount_cents, row.currency);
            }
            await onPaidRef.current();
            return;
          }
          if (row?.status === "rejected" || row?.status === "cancelled") {
            toast.error(
              "O pagamento com cartão não foi aprovado. Tente outro cartão ou pague com Pix.",
              { id: toastId },
            );
            return;
          }
        } catch {
          // Temporary provider errors are retried.
        }
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
      toast.info(
        "Ainda estamos aguardando a confirmação do cartão. Assim que o Mercado Pago aprovar, seu acesso é liberado automaticamente.",
        { id: toastId },
      );
    })();
  }, []);

  return null;
}
