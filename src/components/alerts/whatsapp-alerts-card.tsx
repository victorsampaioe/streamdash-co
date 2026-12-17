import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Send, CheckCircle2, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { vitrineSession } from "@/lib/backend/selected/vitrine-session";

export const WHATSAPP_API = "https://streammonitor-whatsapp.victorsampaio133.workers.dev";

type ArtTheme = "blue" | "purple" | "red" | "cards-red" | "cards-blue" | "cards-purple" | "dia-red" | "dia-blue" | "dia-purple" | "gold-red" | "gold-blue" | "gold-purple";
type Settings = {
  phone: string; enabled: boolean; alerts: boolean; reminders: boolean; activations: boolean;
  artFootball: boolean; artBasketball: boolean; artUfc: boolean; artTheme: ArtTheme;
  /** null = never asked; banners are only sent after an explicit yes. */
  artConsent?: boolean | null;
};
/** Without consent the banners are not sent, so the switches show as off. */
const effective = (s: Settings): Settings => s.artConsent === true ? s : { ...s, artFootball: false, artBasketball: false, artUfc: false };
const THEMES: { id: ArtTheme; label: string; swatch: string }[] = [
  { id: "purple", label: "Arena Roxa", swatch: "linear-gradient(135deg,#3b0764,#d65bff)" },
  { id: "blue", label: "Arena Azul", swatch: "linear-gradient(135deg,#0b1f4d,#146df2)" },
  { id: "red", label: "Arena Vermelha", swatch: "linear-gradient(135deg,#450a0a,#ff404c)" },
  { id: "cards-red", label: "Cards com Jogador · Vermelho", swatch: "linear-gradient(135deg,#1a1a1f 0 45%,#e3141b 45%)" },
  { id: "cards-blue", label: "Cards com Jogador · Azul", swatch: "linear-gradient(135deg,#1a1a1f 0 45%,#1466ee 45%)" },
  { id: "cards-purple", label: "Cards com Jogador · Roxo", swatch: "linear-gradient(135deg,#1a1a1f 0 45%,#8a2be2 45%)" },
  { id: "dia-red", label: "Jogos do Dia · Vermelho", swatch: "linear-gradient(135deg,#450a0a,#ff404c)" },
  { id: "dia-blue", label: "Jogos do Dia · Azul", swatch: "linear-gradient(135deg,#0b1f4d,#146df2)" },
  { id: "dia-purple", label: "Jogos do Dia · Roxo", swatch: "linear-gradient(135deg,#3b0764,#8a2be2)" },
];

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const s = await vitrineSession();
  const res = await fetch(WHATSAPP_API + path, {
    method: init?.method ?? "GET",
    headers: { ...s.headers, "content-type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Não foi possível falar com o serviço de WhatsApp.");
  return data as T;
}

const digits = (v: string) => v.replace(/\D/g, "");
const phoneOk = (v: string) => { const d = digits(v); return d.length >= 10 && d.length <= 15; };
function pretty(phone: string) {
  const d = digits(phone).replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return phone;
}

export function WhatsAppAlertsCard() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["whatsapp-alerts"],
    queryFn: () => call<{ settings: Settings | null; serviceReady: boolean }>("/v1/settings"),
    staleTime: 30_000,
  });
  const [form, setForm] = useState<Settings>({ phone: "", enabled: true, alerts: true, reminders: true, activations: true,
    artFootball: false, artBasketball: false, artUfc: false, artTheme: "purple" });
  useEffect(() => {
    if (q.data?.settings) setForm({ ...effective(q.data.settings), phone: pretty(q.data.settings.phone) });
  }, [q.data?.settings]);

  const save = useMutation({
    // Turning a banner switch on here is the customer's own authorization.
    mutationFn: (next: Settings) => call<{ ok: boolean }>("/v1/settings", { method: "POST",
      body: { ...next, artConsent: next.artFootball || next.artBasketball || next.artUfc ? true : next.artConsent } }),
    onSuccess: (_r, next) => {
      void qc.invalidateQueries({ queryKey: ["whatsapp-alerts"] });
      toast.success(next.enabled ? "WhatsApp salvo! Você vai receber uma mensagem de confirmação." : "Avisos no WhatsApp desligados.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const test = useMutation({
    mutationFn: () => call<{ ok: boolean }>("/v1/test", { method: "POST", body: {} }),
    onSuccess: () => toast.success("Teste na fila! Chega no seu WhatsApp em até 2 minutos."),
    onError: (e: Error) => toast.error(e.message),
  });

  const saved = q.data?.settings ? effective(q.data.settings) : undefined;
  const dirty = !saved || digits(saved.phone) !== digits(form.phone).replace(/^(?=\d{10,11}$)/, "55") ||
    saved.enabled !== form.enabled || saved.alerts !== form.alerts || saved.reminders !== form.reminders || saved.activations !== form.activations ||
    saved.artFootball !== form.artFootball || saved.artBasketball !== form.artBasketball || saved.artUfc !== form.artUfc || saved.artTheme !== form.artTheme;
  const set = (k: keyof Settings) => (v: boolean) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Card className="p-4 sm:p-6 space-y-5 border-emerald-500/30">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-emerald-500/15 p-2.5"><MessageCircle className="h-6 w-6 text-emerald-500" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Configure seu WhatsApp <span className="ml-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-500">Automático</span></h2>
          <p className="text-sm text-muted-foreground">Receba as quedas dos seus servidores, os lembretes da assinatura e o andamento das ativações direto no WhatsApp. Você liga e desliga quando quiser.</p>
        </div>
      </div>

      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : q.isError ? (
        <div className="flex items-center gap-3 text-sm"><p className="text-destructive">{(q.error as Error).message}</p><Button variant="outline" size="sm" onClick={() => void q.refetch()}>Tentar de novo</Button></div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="wa-phone">Seu WhatsApp (com DDD)</Label>
              <Input id="wa-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(85) 99999-9999" maxLength={20}
                value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/[^\d\s()+-]/g, "") }))} className="h-11" />
            </div>
            <div className="flex items-center gap-3 rounded-lg border px-3 h-11">
              <Switch id="wa-enabled" checked={form.enabled} onCheckedChange={set("enabled")} />
              <Label htmlFor="wa-enabled" className="cursor-pointer">{form.enabled ? "Ligado" : "Desligado"}</Label>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ["alerts", "Quedas e retornos", "Servidor caiu ou voltou"],
              ["reminders", "Lembretes da assinatura", "3 dias, 1 dia e no vencimento"],
              ["activations", "Ativações de apps", "Enviada, ativada ou com erro"],
            ] as const).map(([k, title, hint]) => (
              <label key={k} className={`flex items-start gap-3 rounded-lg border p-3 ${form.enabled ? "" : "opacity-50"}`}>
                <Switch checked={form[k]} disabled={!form.enabled} onCheckedChange={set(k)} />
                <span className="text-sm"><span className="font-medium">{title}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
              </label>
            ))}
          </div>

          <div className={`space-y-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 ${form.enabled ? "" : "opacity-50"}`}>
            <div className="flex items-start gap-2">
              <ImageIcon className="mt-0.5 h-5 w-5 text-violet-400" />
              <div>
                <p className="font-semibold">Artes do dia no WhatsApp</p>
                <p className="text-xs text-muted-foreground">Todo dia, a partir das 7h, a arte dos jogos chega pronta com a sua logo e o seu WhatsApp (cadastre em Minha conta → Minha logo e WhatsApp). Só chega quando houver jogos e só se você ligar abaixo e salvar.</p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {([
                ["artFootball", "⚽ Futebol", form.artTheme.startsWith("gold-")?"Até 12 jogos em 2 artes Gold":"Até 16 jogos, em 2 artes"],
                ["artBasketball", "🏀 Basquete", "Principais jogos do dia"],
                ["artUfc", "🥊 UFC", "Uma vez por evento"],
              ] as const).map(([k, title, hint]) => (
                <label key={k} className="flex items-start gap-3 rounded-lg border p-3">
                  <Switch checked={form[k]} disabled={!form.enabled} onCheckedChange={set(k)} />
                  <span className="text-sm"><span className="font-medium">{title}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
                </label>
              ))}
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Tema da arte de futebol</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!form.enabled} aria-pressed={form.artTheme.startsWith("gold-")}
                  onClick={()=>setForm(f=>({...f,artTheme:("gold-"+(/(red|blue|purple)$/.exec(f.artTheme)?.[1]||"purple")) as ArtTheme}))}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${form.artTheme.startsWith("gold-")?"border-amber-400 ring-2 ring-amber-400/50":"border-amber-500/40"}`}>
                  <span className="h-5 w-5 rounded-full border border-white/30" style={{background:"linear-gradient(135deg,#3b2406,#ffce53,#9d6414)"}}/>Modelo 9 · Jogos do Dia Gold
                </button>
                {THEMES.map((t) => (
                  <button key={t.id} type="button" disabled={!form.enabled} aria-pressed={form.artTheme === t.id}
                    onClick={() => setForm((f) => ({ ...f, artTheme: t.id }))}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${form.artTheme === t.id ? "border-violet-400 ring-2 ring-violet-400/50" : "border-border"}`}>
                    <span className="h-5 w-5 rounded-full border border-white/30" style={{ background: t.swatch }} />{t.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">O Gold é um modelo de futebol. Basquete, UFC e Destaque da Rodada mantêm seus modelos. Salve as alterações para aplicar aos próximos envios.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button className="bg-emerald-600 hover:bg-emerald-500 text-white" disabled={save.isPending || !dirty || (form.enabled && !phoneOk(form.phone))}
              onClick={() => save.mutate(form)}>
              {save.isPending ? "Salvando…" : saved ? "Salvar alterações" : "Ativar avisos no WhatsApp"}
            </Button>
            {saved?.enabled && (
              <Button variant="outline" disabled={test.isPending || dirty} onClick={() => test.mutate()}>
                <Send className="mr-2 h-4 w-4" /> Enviar teste
              </Button>
            )}
          </div>
          {form.enabled && form.phone && !phoneOk(form.phone) && <p className="text-xs text-amber-500">Informe o número com DDD, por exemplo: (85) 99999-9999.</p>}
          {saved?.enabled && !dirty && <p className="flex items-center gap-2 text-sm text-emerald-500"><CheckCircle2 className="h-4 w-4" /> Avisos ativos para {pretty(saved.phone)}.</p>}
          {q.data && !q.data.serviceReady && <p className="text-xs text-muted-foreground">O envio pelo WhatsApp está em fase final de liberação. Deixe seu número salvo: os avisos começam a chegar assim que for ativado.</p>}
          <p className="text-xs text-muted-foreground">Para proteger o número, os avisos saem com intervalo e, se acontecerem vários ao mesmo tempo, chegam juntos numa única mensagem. Salve o número que mandar a confirmação nos seus contatos.</p>
        </>
      )}
    </Card>
  );
}
