import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { brl, waPro } from "@/lib/backend/selected/whatsapp-pro-api";

type Overview = {
  config: {
    salesEnabled: boolean;
    priceCents: number;
    promoCents: number;
    promoSlots: number;
    dryRun: boolean;
    manualRelease: boolean;
    goalStart: number | null;
  };
  partner: {
    tokenConfigured: boolean;
    encKey: boolean;
    spareDays: number | null;
    error: string | null;
  };
  counts: Record<
    "subscribers" | "active" | "connected" | "disconnected" | "suspended" | "waitingBalance",
    number
  >;
  orders: { status: string; n: number }[];
  revenueMonthCents: number;
  paidOrdersMonth: number;
  revenueTotalCents: number;
  marginCents: number;
  costs: {
    channels: number;
    perChannelCents: number;
    whapiMonthCents: number;
    aiTokens: number;
    aiCalls: number;
    aiCostCents: number;
    infraNote: string;
  };
  goal: {
    activeChannels: number;
    target: number;
    startMs: number | null;
    deadlineMs: number | null;
    daysLeft: number | null;
  };
  tiers: { from: number; to: number | null; cents: number }[];
  tenants: {
    owner_id: string;
    status: string;
    channel_id: string | null;
    conn: string | null;
    phone: string | null;
    paid_until_ms: number | null;
    ai_enabled: number;
    updated_ms: number;
  }[];
  provisions: {
    order_id: string;
    owner_id: string;
    kind: string;
    status: string;
    attempts: number;
    detail: string | null;
    created_ms: number;
  }[];
  audit: {
    id: number;
    owner_id: string | null;
    kind: string;
    detail: string | null;
    created_ms: number;
  }[];
};
const dt = (ms?: number | null) =>
  ms ? new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
const Stat = ({ l, v, tone = "" }: { l: string; v: string | number; tone?: string }) => (
  <div className="rounded-xl border p-3">
    <p className="text-xs text-muted-foreground">{l}</p>
    <p className={`text-2xl font-black ${tone}`}>{v}</p>
  </div>
);

export default function WhatsAppProAdmin() {
  const q = useQuery({
    queryKey: ["wapro-admin"],
    queryFn: () => waPro<Overview>("admin/overview"),
    refetchInterval: 30000,
  });
  const [f, setF] = useState({ price: "", promo: "", slots: "", goal: "" });
  const [msg, setMsg] = useState("");
  const d = q.data;
  useEffect(() => {
    if (d)
      setF({
        price: (d.config.priceCents / 100).toFixed(2),
        promo: (d.config.promoCents / 100).toFixed(2),
        slots: String(d.config.promoSlots),
        goal: d.config.goalStart ? new Date(d.config.goalStart).toISOString().slice(0, 10) : "",
      });
  }, [d?.config.priceCents, d?.config.promoCents, d?.config.promoSlots, d?.config.goalStart]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(body: Record<string, unknown>, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    setMsg("");
    try {
      await waPro("admin/config", body);
      setMsg("Salvo.");
      void q.refetch();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro");
    }
  }
  async function tenant(owner: string, action: string, order?: string) {
    await waPro("admin/tenant", { owner, action, order }).catch(() => null);
    void q.refetch();
  }
  async function release(owner: string, order: string) {
    if (
      !confirm(
        "Já comprou/garantiu os dias desse canal na Whapi? Ao liberar, o sistema cria (ou renova) o número deste assinante agora.",
      )
    )
      return;
    await tenant(owner, "release", order);
  }
  if (q.isLoading) return <p className="p-6">Carregando…</p>;
  if (!d)
    return (
      <p className="p-6 text-red-500">{q.error instanceof Error ? q.error.message : "Erro"}</p>
    );
  const cents = (s: string) => Math.round(Number(s.replace(",", ".")) * 100);
  const g = d.goal,
    pct = Math.min(100, Math.round((g.activeChannels / g.target) * 100));
  const current = d.tiers.find(
    (t) => g.activeChannels >= t.from && (t.to === null || g.activeChannels <= t.to),
  );
  return (
    <main className="mx-auto max-w-6xl space-y-5 pb-16">
      <div>
        <h1 className="text-2xl font-black">WhatsApp IA PRO — White Label</h1>
        <p className="text-sm text-muted-foreground">
          Pix pelo Mercado Pago. Canais só são criados ou renovados depois do pagamento confirmado e
          da sua liberação.
        </p>
      </div>

      {d.provisions.some((p) => p.status === "awaiting_release") && (
        <Card className="space-y-2 border-amber-400/50 bg-amber-500/10 p-4">
          <p className="font-bold">💰 Pagamentos confirmados aguardando sua liberação</p>
          <p className="text-xs text-muted-foreground">
            Compre os dias na Whapi e depois clique em Liberar. O assinante já foi avisado de que o
            pagamento chegou.
          </p>
          {d.provisions
            .filter((p) => p.status === "awaiting_release")
            .map((p) => (
              <div
                key={p.order_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background/60 p-2 text-sm"
              >
                <span>
                  {p.kind === "renewal" ? "Renovação" : "Novo número"} · usuário{" "}
                  {p.owner_id.slice(0, 8)} · pago em {dt(p.created_ms)}
                </span>
                <Button size="sm" onClick={() => void release(p.owner_id, p.order_id)}>
                  Liberar
                </Button>
              </div>
            ))}
        </Card>
      )}

      <Card className="grid gap-4 p-5 md:grid-cols-2">
        <div className="space-y-3">
          <p className="font-bold">Controles</p>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">Vendas públicas</p>
              <p className="text-xs text-muted-foreground">
                Desligado: só administradores conseguem comprar.
              </p>
            </div>
            <Switch
              checked={d.config.salesEnabled}
              onCheckedChange={(v) =>
                void save(
                  { salesEnabled: v },
                  v ? "Liberar a venda do WhatsApp IA PRO para todos os assinantes?" : undefined,
                )
              }
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">Liberação manual</p>
              <p className="text-xs text-muted-foreground">
                Ligado: depois do pagamento, o número só é criado quando você clicar em Liberar.
              </p>
            </div>
            <Switch
              checked={d.config.manualRelease}
              onCheckedChange={(v) =>
                void save(
                  { manualRelease: v },
                  v
                    ? undefined
                    : "Desligar a liberação manual? Os números passam a ser criados sozinhos logo após o pagamento, usando o saldo de dias da Whapi.",
                )
              }
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">Modo teste (simulação)</p>
              <p className="text-xs text-muted-foreground">
                Ligado: pagamentos confirmados NÃO contratam canais reais na Whapi.
              </p>
            </div>
            <Switch
              checked={d.config.dryRun}
              onCheckedChange={(v) =>
                void save(
                  { dryRun: v },
                  v
                    ? undefined
                    : "Desligar o modo teste? A partir de agora, cada pedido PAGO cria ou renova um canal real e consome dias do saldo de parceiro.",
                )
              }
            />
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <label>
              Preço (R$)
              <Input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
            </label>
            <label>
              Promoção (R$)
              <Input value={f.promo} onChange={(e) => setF({ ...f, promo: e.target.value })} />
            </label>
            <label>
              Vagas promo
              <Input value={f.slots} onChange={(e) => setF({ ...f, slots: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap items-end gap-2 text-sm">
            <label>
              Início da meta
              <Input
                type="date"
                value={f.goal}
                onChange={(e) => setF({ ...f, goal: e.target.value })}
              />
            </label>
            <Button
              onClick={() =>
                void save({
                  priceCents: cents(f.price),
                  promoCents: cents(f.promo),
                  promoSlots: Number(f.slots),
                  ...(f.goal ? { goalStart: f.goal + "T03:00:00Z" } : {}),
                })
              }
            >
              Salvar preços e meta
            </Button>
          </div>
          {msg && <p className="text-sm text-emerald-600">{msg}</p>}
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-bold">Parceiro Whapi</p>
          <p>
            Token de parceiro:{" "}
            {d.partner.tokenConfigured
              ? "✅ configurado"
              : "❌ falta WHAPI_PARTNER_TOKEN na Cloudflare"}
          </p>
          <p>Criptografia: {d.partner.encKey ? "✅ ativa" : "❌"}</p>
          <p>
            Saldo de dias: <b>{d.partner.spareDays ?? "—"}</b>
            {d.partner.spareDays !== null && d.partner.spareDays < 30 && (
              <span className="text-red-500"> · insuficiente para um novo mês</span>
            )}
          </p>
          {d.partner.error && <p className="text-red-500">Erro: {d.partner.error}</p>}
          <p className="pt-2 font-bold">Meta: {g.target} canais ativos em 3 meses</p>
          <Progress value={pct} />
          <p>
            {g.activeChannels} de {g.target} (inclui o canal principal)
            {g.daysLeft !== null ? ` · faltam ${g.daysLeft} dias` : " · defina a data de início"}
          </p>
          <p>
            Faixa atual:{" "}
            {current
              ? `${current.from}–${current.to ?? "∞"} canais · ${brl(current.cents)}/canal`
              : "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            Descontos de faixa só valem após confirmação da Whapi.
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Stat l="Assinantes (já pagaram)" v={d.counts.subscribers} />
        <Stat l="Ativos" v={d.counts.active} />
        <Stat l="Conectados" v={d.counts.connected} tone="text-emerald-600" />
        <Stat l="Desconectados" v={d.counts.disconnected} tone="text-amber-600" />
        <Stat l="Vencidos" v={d.counts.suspended} />
        <Stat l="Aguardando saldo" v={d.counts.waitingBalance} tone="text-red-600" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat l="Receita do mês" v={brl(d.revenueMonthCents)} />
        <Stat l="Custo Whapi/mês (est.)" v={brl(d.costs.whapiMonthCents)} />
        <Stat l="Custo IA no mês (est.)" v={brl(d.costs.aiCostCents)} />
        <Stat
          l="Margem estimada"
          v={brl(d.marginCents)}
          tone={d.marginCents >= 0 ? "text-emerald-600" : "text-red-600"}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Receita total: {brl(d.revenueTotalCents)} · pedidos pagos no mês: {d.paidOrdersMonth} ·
        chamadas de IA no mês: {d.costs.aiCalls} · {d.costs.infraNote} · pedidos por status:{" "}
        {d.orders.map((o) => `${o.status} ${o.n}`).join(", ") || "nenhum"}
      </p>

      <Card className="overflow-x-auto p-4">
        <p className="mb-2 font-bold">Assinantes do PRO</p>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-muted-foreground">
              <th>Usuário</th>
              <th>Status</th>
              <th>Conexão</th>
              <th>Número</th>
              <th>Válido até</th>
              <th>Canal</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {d.tenants.map((t) => (
              <tr key={t.owner_id} className="border-t">
                <td className="py-1 font-mono">{t.owner_id.slice(0, 8)}</td>
                <td>{t.status}</td>
                <td>{t.conn || "—"}</td>
                <td>{t.phone ? "+" + t.phone : "—"}</td>
                <td>{dt(t.paid_until_ms)}</td>
                <td className="font-mono">{t.channel_id || "—"}</td>
                <td className="space-x-1 text-right">
                  {t.status === "active" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void tenant(t.owner_id, "suspend")}
                    >
                      Suspender
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void tenant(t.owner_id, "resume")}
                    >
                      Reativar
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void tenant(t.owner_id, "retry")}
                  >
                    Reprocessar
                  </Button>
                </td>
              </tr>
            ))}
            {!d.tenants.length && (
              <tr>
                <td colSpan={7} className="py-3 text-muted-foreground">
                  Nenhum assinante ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="max-h-96 overflow-y-auto p-4 text-xs">
          <p className="mb-2 text-sm font-bold">Provisionamentos</p>
          {d.provisions.map((p) => (
            <p key={p.order_id} className="border-t py-1">
              <b>{p.status}</b> · {p.kind} · {p.owner_id.slice(0, 8)} · {dt(p.created_ms)} · tent.{" "}
              {p.attempts}
              {p.detail ? ` · ${p.detail.slice(0, 120)}` : ""}
              {p.status === "awaiting_release" && (
                <Button
                  size="sm"
                  className="ml-2 h-6 px-2 text-xs"
                  onClick={() => void release(p.owner_id, p.order_id)}
                >
                  Liberar
                </Button>
              )}
            </p>
          ))}
          {!d.provisions.length && <p className="text-muted-foreground">Nenhum.</p>}
        </Card>
        <Card className="max-h-96 overflow-y-auto p-4 text-xs">
          <p className="mb-2 text-sm font-bold">Auditoria e erros</p>
          {d.audit.map((a) => (
            <p
              key={a.id}
              className={`border-t py-1 ${/error|failed/.test(a.kind) ? "text-red-500" : ""}`}
            >
              {dt(a.created_ms)} · <b>{a.kind}</b>
              {a.owner_id ? ` · ${a.owner_id.slice(0, 8)}` : ""}
              {a.detail ? ` · ${a.detail.slice(0, 140)}` : ""}
            </p>
          ))}
        </Card>
      </div>
    </main>
  );
}
