import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, MessageCircle, Send, UserRound, ShoppingCart, AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { vitrineSession } from "@/lib/backend/selected/vitrine-session";
import { WHATSAPP_API } from "@/components/alerts/whatsapp-alerts-card";

type Config = {
  enabled: boolean; testNumbers: string[]; welcome: string; perChatHour: number; aiPerDay: number;
  features: Record<string, boolean>;
};
type Overview = {
  config: Config; today: Record<string, number>; week: Record<string, number>; openTickets: number; chats: number; humanChats: number;
  errors: { kind: string; detail: string; created_ms: number }[];
  orders: { kind: string; method: string | null; n: number; cents: number | null }[];
  features: string[]; aiAvailable: boolean;
};
type Conversation = { wa_id: string; name: string | null; owner_id: string | null; mode: string; last_in_ms: number | null; in_count: number; out_count: number; last_text: string | null; open_ticket: number };
type Message = { dir: "in" | "out" | "admin"; text: string; intent: string | null; created_ms: number };
type Ticket = { id: string; wa_id: string; name: string | null; subject: string; summary: string; status: string; created_ms: number };
type Order = { id: string; wa_id: string; kind: string; method: string | null; app_name: string | null; amount_cents: number | null; status: string | null; created_ms: number };

const FEATURE_LABEL: Record<string, string> = {
  prices: "Preços dos aplicativos", activate: "Ativar aplicativo (Pix/saldo)", wallet: "Carteira e recarga", subscription: "Consultar assinatura",
  renew: "Renovar assinatura (Pix)", activations: "Minhas ativações", raffles: "Sorteios", banners: "Vitrine de banners",
  human: "Atendimento humano", faq: "Dúvidas gerais (IA)",
};
const KIND_LABEL: Record<string, string> = { activation: "Ativação", topup: "Recarga", renewal: "Renovação" };
const brl = (c: number | null | undefined) => ((Number(c) || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const when = (ms: number | null | undefined) => ms ? new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
const phone = (wa: string) => "+" + wa;

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const s = await vitrineSession();
  const res = await fetch(WHATSAPP_API + "/v1/admin/ai" + path, {
    method: init?.method ?? "GET",
    headers: { ...s.headers, "content-type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Não foi possível falar com o serviço de WhatsApp.");
  return data as T;
}

export default function WhatsAppAiAdmin() {
  const qc = useQueryClient();
  const overview = useQuery({ queryKey: ["wa-ai", "overview"], queryFn: () => call<Overview>("/overview"), refetchInterval: 30_000 });
  const [form, setForm] = useState<Config | null>(null);
  const [tests, setTests] = useState("");
  useEffect(() => {
    if (overview.data?.config && !form) { setForm(overview.data.config); setTests((overview.data.config.testNumbers || []).join(", ")); }
  }, [overview.data, form]);
  const save = useMutation({
    mutationFn: (c: Partial<Config>) => call<{ config: Config }>("/config", { method: "POST", body: c }),
    onSuccess: (r) => { setForm(r.config); toast.success("Configuração salva."); qc.invalidateQueries({ queryKey: ["wa-ai"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const sales = useMemo(() => {
    const o = overview.data?.orders ?? [];
    const sum = (f: (x: Overview["orders"][number]) => boolean) => o.filter(f).reduce((a, x) => ({ n: a.n + x.n, c: a.c + (x.cents || 0) }), { n: 0, c: 0 });
    return {
      actPix: sum((x) => x.kind === "activation" && x.method === "pix"),
      actWallet: sum((x) => x.kind === "activation" && x.method === "wallet"),
      topup: sum((x) => x.kind === "topup"),
      renewal: sum((x) => x.kind === "renewal"),
    };
  }, [overview.data]);

  if (overview.isLoading) return <div className="p-6 text-sm text-muted-foreground">Carregando WhatsApp IA...</div>;
  if (overview.isError) return <div className="p-6"><Card className="p-5 text-sm">{(overview.error as Error).message} <Button variant="outline" className="ml-3" onClick={() => overview.refetch()}>Tentar novamente</Button></Card></div>;
  const ov = overview.data!;
  const cfg = form ?? ov.config;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#25d366] text-white"><Bot className="h-6 w-6" /></span>
          <div>
            <h1 className="text-2xl font-black">WhatsApp IA</h1>
            <p className="text-sm text-muted-foreground">Atendimento automático 24h pela Whapi.Cloud, com dados reais do Stream Monitor.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border px-4 py-2">
          <Label htmlFor="ai-on" className="font-bold">{cfg.enabled ? "IA ligada para todos" : "IA desligada (só números de teste)"}</Label>
          <Switch id="ai-on" checked={cfg.enabled} onCheckedChange={(v) => save.mutate({ enabled: v })} />
        </div>
      </div>
      {!ov.aiAvailable && <Card className="border-amber-400/40 p-3 text-sm">⚠️ Workers AI indisponível no momento: o atendimento segue por regras e menu.</Card>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<MessageCircle className="h-4 w-4" />} label="Mensagens hoje" value={`${ov.today.msgs_in ?? 0} recebidas · ${ov.today.msgs_out ?? 0} enviadas`} />
        <Stat icon={<Bot className="h-4 w-4" />} label="Consumo da IA hoje" value={`${ov.today.ai_calls ?? 0} chamadas · ${(ov.today.ai_tokens ?? 0).toLocaleString("pt-BR")} tokens`} hint={`Limite diário: ${cfg.aiPerDay}`} />
        <Stat icon={<UserRound className="h-4 w-4" />} label="Atendimentos pendentes" value={String(ov.openTickets)} hint={`${ov.humanChats} conversa(s) com humano · ${ov.chats} no total`} />
        <Stat icon={<ShoppingCart className="h-4 w-4" />} label="Vendas pelo WhatsApp" value={brl(sales.actPix.c + sales.actWallet.c + sales.topup.c + sales.renewal.c)} hint="Pedidos gerados (Pix emitido ou saldo)" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ativações por Pix" value={`${sales.actPix.n} · ${brl(sales.actPix.c)}`} />
        <Stat label="Ativações com saldo" value={`${sales.actWallet.n} · ${brl(sales.actWallet.c)}`} />
        <Stat label="Recargas da carteira" value={`${sales.topup.n} · ${brl(sales.topup.c)}`} />
        <Stat label="Renovações (Pix)" value={`${sales.renewal.n} · ${brl(sales.renewal.c)}`} />
      </div>

      <Tabs defaultValue="conversas">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="conversas">Conversas</TabsTrigger>
          <TabsTrigger value="atendimentos">Atendimentos {ov.openTickets ? <Badge className="ml-2">{ov.openTickets}</Badge> : null}</TabsTrigger>
          <TabsTrigger value="pedidos">Pedidos</TabsTrigger>
          <TabsTrigger value="config">Configurações</TabsTrigger>
          <TabsTrigger value="erros">Erros {ov.errors.length ? <Badge variant="destructive" className="ml-2">{ov.errors.length}</Badge> : null}</TabsTrigger>
        </TabsList>
        <TabsContent value="conversas"><Conversations /></TabsContent>
        <TabsContent value="atendimentos"><Tickets /></TabsContent>
        <TabsContent value="pedidos"><Orders /></TabsContent>
        <TabsContent value="config">
          <Card className="space-y-5 p-5">
            <div>
              <Label className="font-bold">Funcionalidades</Label>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {ov.features.map((f) => (
                  <label key={f} className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
                    {FEATURE_LABEL[f] ?? f}
                    <Switch checked={cfg.features[f] !== false} onCheckedChange={(v) => save.mutate({ features: { ...cfg.features, [f]: v } })} />
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="welcome" className="font-bold">Mensagem de boas-vindas</Label>
              <Textarea id="welcome" className="mt-2" rows={3} value={cfg.welcome} onChange={(e) => setForm({ ...cfg, welcome: e.target.value })} />
              <p className="mt-1 text-xs text-muted-foreground">O menu com as opções numeradas aparece logo abaixo dela.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><Label>Mensagens por conversa / hora</Label><Input type="number" min={5} max={200} value={cfg.perChatHour} onChange={(e) => setForm({ ...cfg, perChatHour: Number(e.target.value) })} /></div>
              <div><Label>Limite de chamadas da IA / dia</Label><Input type="number" min={50} max={50000} value={cfg.aiPerDay} onChange={(e) => setForm({ ...cfg, aiPerDay: Number(e.target.value) })} /></div>
              <div><Label>Números de teste (com IA desligada)</Label><Input value={tests} placeholder="558599999999" onChange={(e) => setTests(e.target.value)} /></div>
            </div>
            <Button disabled={save.isPending} onClick={() => save.mutate({ welcome: cfg.welcome, perChatHour: cfg.perChatHour, aiPerDay: cfg.aiPerDay, testNumbers: tests.split(/[,\s]+/).filter(Boolean) })}>Salvar configurações</Button>
          </Card>
        </TabsContent>
        <TabsContent value="erros">
          <Card className="divide-y p-0">
            {ov.errors.length === 0 && <p className="p-5 text-sm text-muted-foreground">Nenhum erro registrado. ✅</p>}
            {ov.errors.map((e, i) => (
              <div key={i} className="flex gap-3 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /><div><b>{e.kind}</b> <span className="text-muted-foreground">· {when(e.created_ms)}</span><p className="break-all text-muted-foreground">{e.detail}</p></div></div>
            ))}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ icon, label, value, hint }: { icon?: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{icon}{label}</p>
      <p className="mt-1 text-lg font-black">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

function Conversations() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["wa-ai", "conversations"], queryFn: () => call<{ items: Conversation[] }>("/conversations"), refetchInterval: 15_000 });
  const [sel, setSel] = useState<string | null>(null);
  const msgs = useQuery({ queryKey: ["wa-ai", "messages", sel], enabled: !!sel, queryFn: () => call<{ items: Message[] }>("/messages?wa=" + sel), refetchInterval: 8_000 });
  const [text, setText] = useState("");
  const act = useMutation({
    mutationFn: (a: { path: string; body: Record<string, unknown> }) => call("/" + a.path, { method: "POST", body: a.body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["wa-ai"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const current = list.data?.items.find((c) => c.wa_id === sel);
  return (
    <div className="grid gap-3 lg:grid-cols-[340px_1fr]">
      <Card className="max-h-[620px] divide-y overflow-auto p-0">
        <div className="flex items-center justify-between p-3"><b className="text-sm">Conversas</b><Button size="icon" variant="ghost" onClick={() => list.refetch()}><RefreshCw className="h-4 w-4" /></Button></div>
        {(list.data?.items ?? []).length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhuma conversa ainda.</p>}
        {(list.data?.items ?? []).map((c) => (
          <button key={c.wa_id} onClick={() => setSel(c.wa_id)} className={"block w-full p-3 text-left text-sm hover:bg-muted/50 " + (sel === c.wa_id ? "bg-muted" : "")}>
            <div className="flex items-center justify-between gap-2">
              <b className="truncate">{c.name || phone(c.wa_id)}</b>
              <span className="shrink-0 text-xs text-muted-foreground">{when(c.last_in_ms)}</span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              {c.mode === "human" ? <Badge variant="destructive">Humano</Badge> : <Badge variant="secondary">IA</Badge>}
              {c.owner_id ? <Badge variant="outline">Cliente</Badge> : <Badge variant="outline">Não vinculado</Badge>}
              {c.open_ticket ? <Badge>Pendente</Badge> : null}
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">{c.last_text}</p>
          </button>
        ))}
      </Card>
      <Card className="flex max-h-[620px] flex-col p-0">
        {!current ? <p className="p-5 text-sm text-muted-foreground">Selecione uma conversa.</p> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
              <div><b>{current.name || phone(current.wa_id)}</b><p className="text-xs text-muted-foreground">{phone(current.wa_id)} · {current.in_count} recebidas · {current.out_count} enviadas</p></div>
              {current.mode === "human"
                ? <Button size="sm" variant="outline" onClick={() => act.mutate({ path: "release", body: { wa: current.wa_id } })}>Finalizar e reativar IA</Button>
                : <Button size="sm" variant="outline" onClick={() => act.mutate({ path: "takeover", body: { wa: current.wa_id } })}>Assumir atendimento</Button>}
            </div>
            <div className="flex-1 space-y-2 overflow-auto p-3">
              {(msgs.data?.items ?? []).map((m, i) => (
                <div key={i} className={"max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm " + (m.dir === "in" ? "bg-muted" : m.dir === "admin" ? "ml-auto bg-blue-500/15" : "ml-auto bg-emerald-500/15")}>
                  {m.text}
                  <div className="mt-1 text-[10px] text-muted-foreground">{m.dir === "admin" ? "Você" : m.dir === "out" ? "IA" : "Cliente"} · {when(m.created_ms)}{m.intent ? " · " + m.intent : ""}</div>
                </div>
              ))}
            </div>
            <form className="flex gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act.mutate({ path: "reply", body: { wa: current.wa_id, text } }, { onSuccess: () => setText("") }); }}>
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Responder como atendente (pausa a IA nesta conversa)" />
              <Button type="submit" disabled={act.isPending}><Send className="h-4 w-4" /></Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}

function Tickets() {
  const q = useQuery({ queryKey: ["wa-ai", "tickets"], queryFn: () => call<{ items: Ticket[] }>("/tickets"), refetchInterval: 20_000 });
  const qc = useQueryClient();
  const release = useMutation({ mutationFn: (wa: string) => call("/release", { method: "POST", body: { wa } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["wa-ai"] }) });
  return (
    <Card className="divide-y p-0">
      {(q.data?.items ?? []).length === 0 && <p className="p-5 text-sm text-muted-foreground">Nenhum atendimento.</p>}
      {(q.data?.items ?? []).map((t) => (
        <div key={t.id} className="space-y-2 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{t.name || phone(t.wa_id)} · {t.subject}</b>
            <div className="flex items-center gap-2">
              <Badge variant={t.status === "open" ? "destructive" : "secondary"}>{t.status === "open" ? "Pendente" : "Finalizado"}</Badge>
              <span className="text-xs text-muted-foreground">{when(t.created_ms)}</span>
              {t.status === "open" && <Button size="sm" variant="outline" onClick={() => release.mutate(t.wa_id)}>Finalizar e reativar IA</Button>}
            </div>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl bg-muted p-3 text-xs">{t.summary}</pre>
        </div>
      ))}
    </Card>
  );
}

function Orders() {
  const q = useQuery({ queryKey: ["wa-ai", "orders"], queryFn: () => call<{ items: Order[] }>("/orders"), refetchInterval: 30_000 });
  const items = q.data?.items ?? [];
  const pending = items.filter((o) => ["awaiting_payment", "paid_pending_activation", "submitted", "pix_issued", "creating"].includes(String(o.status)));
  const problems = items.filter((o) => ["needs_review", "failed", "incorrect"].includes(String(o.status)));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Pedidos" value={String(items.length)} />
        <Stat label="Pendentes" value={String(pending.length)} />
        <Stat label="Com erro / em análise" value={String(problems.length)} />
      </div>
      <Card className="overflow-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Quando</th><th className="p-3">Tipo</th><th className="p-3">Detalhe</th><th className="p-3">Pagamento</th><th className="p-3">Valor</th><th className="p-3">Situação</th></tr></thead>
          <tbody className="divide-y">
            {items.length === 0 && <tr><td colSpan={6} className="p-4 text-muted-foreground">Nenhum pedido pelo WhatsApp ainda.</td></tr>}
            {items.map((o) => (
              <tr key={o.id}>
                <td className="p-3">{when(o.created_ms)}</td>
                <td className="p-3">{KIND_LABEL[o.kind] ?? o.kind}</td>
                <td className="p-3">{o.app_name || "—"}<div className="text-xs text-muted-foreground">{phone(o.wa_id)}</div></td>
                <td className="p-3">{o.method === "wallet" ? "Saldo" : "Pix"}</td>
                <td className="p-3">{brl(o.amount_cents)}</td>
                <td className="p-3"><Badge variant={["needs_review", "failed", "incorrect"].includes(String(o.status)) ? "destructive" : "secondary"}>{o.status || "—"}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
