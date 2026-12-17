import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { vitrineSession } from "@/lib/backend/selected/vitrine-session";
import { WHATSAPP_API } from "@/components/alerts/whatsapp-alerts-card";

type SettingsReply = { settings: { artConsent?: boolean | null } | null; serviceReady: boolean };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const s = await vitrineSession();
  const res = await fetch(WHATSAPP_API + path, {
    method: body ? "POST" : "GET",
    headers: { ...s.headers, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Não foi possível falar com o serviço de WhatsApp.");
  return data as T;
}

const LATER_KEY = "sm:wa-art-consent-later";

/**
 * Asks once whether the customer wants the daily banners (football, basketball,
 * UFC) sent automatically to their WhatsApp. Nothing is sent until they say yes.
 */
export function WhatsAppArtConsent() {
  const qc = useQueryClient();
  const [later, setLater] = useState(() => {
    try { return sessionStorage.getItem(LATER_KEY) === "1"; } catch { return false; }
  });
  const q = useQuery({
    queryKey: ["whatsapp-alerts"],
    queryFn: () => call<SettingsReply>("/v1/settings"),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const answer = useMutation({
    mutationFn: (accept: boolean) => call<{ ok: boolean }>("/v1/art-consent", { accept }),
    onSuccess: (_r, accept) => {
      void qc.invalidateQueries({ queryKey: ["whatsapp-alerts"] });
      toast.success(accept
        ? "Pronto! As artes do dia vão chegar no seu WhatsApp. Você muda isso em WhatsApp quando quiser."
        : "Combinado, não vamos enviar artes automáticas. Os avisos do servidor continuam normais.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const pending = q.data?.settings != null && q.data.settings.artConsent == null;
  const open = pending && !later && !answer.isSuccess;
  const postpone = () => {
    try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* optional */ }
    setLater(true);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !answer.isPending) postpone(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-1 rounded-2xl bg-violet-500/15 p-3"><ImageIcon className="h-7 w-7 text-violet-400" /></div>
          <DialogTitle className="text-center">Quer receber as artes do dia no WhatsApp?</DialogTitle>
          <DialogDescription className="text-center">
            Todo dia, quando houver jogos, enviamos automaticamente para o seu WhatsApp os banners prontos de futebol
            (e de basquete ou UFC, se você ligar), com a sua logo. Só enviamos se você autorizar.
          </DialogDescription>
        </DialogHeader>
        <p className="text-center text-xs text-muted-foreground">
          Os avisos de queda do servidor, lembretes da assinatura e ativações continuam chegando normalmente.
          Você pode mudar isso a qualquer momento no menu WhatsApp.
        </p>
        <DialogFooter className="gap-2 sm:justify-center">
          <Button variant="outline" disabled={answer.isPending} onClick={() => answer.mutate(false)}>Não, obrigado</Button>
          <Button className="bg-emerald-600 text-white hover:bg-emerald-500" disabled={answer.isPending} onClick={() => answer.mutate(true)}>
            {answer.isPending ? "Salvando…" : "Sim, quero receber"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
