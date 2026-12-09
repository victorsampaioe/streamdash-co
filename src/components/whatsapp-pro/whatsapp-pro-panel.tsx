import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  CheckCircle2,
  Loader2,
  LogOut,
  MessageSquare,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Smartphone,
  UserRound,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  brl,
  waPro,
  waProPay,
  type ProChat,
  type ProMe,
  type ProMessage,
  type ProOrder,
  type ProProfile,
  type ProReady,
} from "@/lib/backend/selected/whatsapp-pro-api";

const ORDER_LABEL: Record<string, string> = {
  creating: "Preparando pedido",
  awaiting_payment: "Aguardando pagamento",
  paid: "Pago",
  expired: "Pix expirado",
  needs_review: "Em conferência",
};
const PROV_LABEL: Record<string, string> = {
  awaiting_release: "Pagamento confirmado · seu número está sendo liberado",
  pending: "Pagamento confirmado · preparando seu número",
  creating: "Criando seu número",
  extending: "Renovando",
  waiting_balance: "Pagamento confirmado · preparando seu número (aguarde)",
  waiting_config: "Pagamento confirmado · em preparação",
  error: "Em análise pela equipe — não pague novamente",
  done: "Pronto",
};
const dt = (ms?: number | null) => (ms ? new Date(ms).toLocaleDateString("pt-BR") : "—");
const hm = (ms: number) =>
  new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/* ---------------- demonstration (static, no data) ---------------- */
const DEMO_CHAT: ["in" | "out" | "agent", string][] = [
  ["in", "Oi, boa noite! Quanto tá o plano?"],
  [
    "out",
    "Boa noite! 😊 Aqui é a Bia, da Sua Empresa.\n\n📺 Mensal: R$ 35,00\n📺 Trimestral: R$ 90,00\n\nQuer fazer um teste grátis de 4 horas?",
  ],
  ["in", '🎤 Áudio: "quero sim, uso numa TV LG"'],
  [
    "out",
    "Perfeito! Na TV LG é só instalar o app pela loja da TV. Te passo o passo a passo e já peço o seu teste para a equipe. ✅",
  ],
  ["in", "Quero falar com uma pessoa"],
  [
    "out",
    "Certo! Já chamei alguém da equipe. Enquanto isso, as respostas automáticas ficam pausadas. 🙋",
  ],
  ["agent", "Oi! Aqui é o João, já liberei o seu teste 👍"],
];
const DEMO_INBOX: [string, string, string, number][] = [
  ["Maria · TV LG", "🙋 Aguardando você", "interessado", 2],
  ["Carlos", "🤖 Plano trimestral, quanto fica?", "novo", 0],
  ["Ana Paula", "🤖 Renovado, obrigado!", "cliente", 0],
];
const DEMO_STEPS: [typeof Bot, string, string][] = [
  [
    QrCode,
    "1. Conecte",
    "Leia o QR Code com o WhatsApp do seu atendimento, igual ao WhatsApp Web.",
  ],
  [Settings2, "2. Ensine", "Cadastre seus planos, preços, horários, apps e tutoriais."],
  [Bot, "3. Atenda 24h", "A IA responde na hora e chama você quando precisar."],
];
function Demo() {
  return (
    <div className="space-y-3">
      <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">Demonstração</p>
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-[2rem] border-4 border-slate-700 bg-[#0b141a] shadow-2xl">
          <div className="flex items-center gap-2 bg-[#202c33] px-3 py-2 text-[#e9edef]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-xs font-black">
              SE
            </span>
            <div>
              <p className="text-sm font-semibold">Sua Empresa</p>
              <p className="text-[10px] text-emerald-300">online · responde na hora</p>
            </div>
          </div>
          <div className="space-y-1.5 p-3">
            {DEMO_CHAT.map(([d, t], i) => (
              <div key={i} className={`flex ${d === "in" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-2.5 py-1.5 text-[12px] text-[#e9edef] ${d === "in" ? "bg-[#005c4b]" : "bg-[#202c33]"}`}
                >
                  {d === "agent" && (
                    <span className="block text-[9px] text-amber-300">Atendente</span>
                  )}
                  {d === "out" && (
                    <span className="block text-[9px] text-emerald-300">Assistente IA</span>
                  )}
                  {t}
                </div>
              </div>
            ))}
          </div>
          <p className="bg-[#202c33] p-2 text-center text-[10px] text-white/50">
            Como o seu cliente vê no WhatsApp
          </p>
        </div>
        <div className="space-y-3">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111b21] text-[#e9edef]">
            <p className="bg-[#202c33] px-3 py-2 text-xs font-semibold">
              Sua central de atendimento
            </p>
            {DEMO_INBOX.map(([n, t, tag, u]) => (
              <div key={n} className="flex items-center gap-3 border-t border-white/5 px-3 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6a7175]">
                  <UserRound className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{n}</span>
                  <span className="block truncate text-xs text-white/60">{t}</span>
                </span>
                <span className="rounded-full bg-emerald-900 px-2 py-0.5 text-[10px]">#{tag}</span>
                {u > 0 && (
                  <span className="rounded-full bg-emerald-500 px-1.5 text-[11px] text-black">
                    {u}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {DEMO_STEPS.map(([Icon, t, d]) => (
              <div key={t} className="rounded-xl border border-white/10 bg-black/20 p-3">
                <Icon className="mb-1 h-5 w-5 text-emerald-400" />
                <p className="text-sm font-bold">{t}</p>
                <p className="text-xs text-white/70">{d}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-white/50">
            Exemplo ilustrativo. O nome, as mensagens e os preços são os que você cadastrar.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------------- checkout (new or renewal) ---------------- */
function Checkout({ renewal }: { renewal: boolean }) {
  const cache = useQueryClient();
  const requestId = useRef<string | null>(null);
  const [ack, setAck] = useState(false),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [sel, setSel] = useState("");
  const ready = useQuery({
    queryKey: ["wapro-ready"],
    queryFn: () => waProPay<ProReady>("ready"),
    retry: false,
    refetchInterval: 30000,
  });
  const orders = useQuery({
    queryKey: ["wapro-orders"],
    queryFn: () => waProPay<{ items: ProOrder[] }>("orders"),
    retry: false,
    refetchInterval: 30000,
  });
  const detail = useQuery({
    queryKey: ["wapro-status", sel],
    queryFn: () => waProPay<ProOrder>("status?orderId=" + encodeURIComponent(sel)),
    enabled: !!sel,
    refetchInterval: (q) => (q.state.data?.status === "awaiting_payment" ? 10000 : false),
  });
  const open = orders.data?.items.find((o) =>
    ["creating", "awaiting_payment", "needs_review"].includes(o.status),
  );
  const o = detail.data;
  const expired =
    o?.status === "awaiting_payment" && !!o.expiresAt && Date.parse(o.expiresAt) <= Date.now();
  useEffect(() => {
    if (o?.status === "paid") void cache.invalidateQueries({ queryKey: ["wapro-me"] });
  }, [o?.status, cache]);
  const r = ready.data;
  const canBuy = !!r && r.entitled && (r.salesEnabled || r.adminPreview);
  async function buy() {
    if (!canBuy || !ack || busy || open) return;
    setBusy(true);
    setMsg("");
    requestId.current ??= crypto.randomUUID();
    try {
      const x = await waProPay<ProOrder>("create", {
        requestId: requestId.current,
        acknowledged: true,
      });
      cache.setQueryData(["wapro-status", x.orderId], x);
      setSel(x.orderId);
      requestId.current = null;
      setAck(false);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Confira seus pedidos antes de tentar de novo.");
    } finally {
      setBusy(false);
      void cache.invalidateQueries({ queryKey: ["wapro-orders"] });
    }
  }
  return (
    <Card className="space-y-4 border-emerald-500/30 bg-gradient-to-br from-slate-950 via-emerald-950/40 to-slate-950 p-5 text-white sm:p-7">
      {!renewal && (
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
            Novo · assinatura adicional
          </p>
          <h2 className="mt-1 text-2xl font-black">Stream Monitor WhatsApp IA PRO</h2>
          <p className="mt-2 text-sm text-emerald-50/80">
            Seu próprio número de WhatsApp com assistente de IA 24h, com o nome e as informações da{" "}
            <b>sua</b> empresa, para atender os <b>seus</b> clientes, e uma central para acompanhar
            e responder as conversas.
          </p>
          <ul className="mt-3 grid gap-1 text-sm text-emerald-50/90 sm:grid-cols-2">
            {[
              "Conecta pelo QR Code, como o WhatsApp Web",
              "IA com seus planos, preços, horários e tutoriais",
              "Entende texto, áudio e imagem",
              "Pausa a IA e chama você quando o cliente pede",
              "Central de atendimento com etiquetas e notas",
              "1 número por assinatura · 30 dias",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!renewal && <Demo />}
      {renewal && <p className="font-bold">Renovar por mais 30 dias</p>}
      {ready.isLoading ? (
        <p className="text-sm">Consultando disponibilidade…</p>
      ) : !r ? (
        <p className="text-sm text-amber-200">
          {ready.error instanceof Error ? ready.error.message : "Indisponível no momento."}
        </p>
      ) : !r.salesEnabled && !r.adminPreview ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm">
          <b className="text-amber-200">Em breve.</b> As vendas ainda não foram liberadas. Você será
          avisado quando abrir.
        </div>
      ) : !r.entitled ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm">
          <p>
            <b className="text-amber-200">Exclusivo para assinantes ativos.</b> Assine o Stream
            Monitor para contratar o WhatsApp IA PRO.
          </p>
          <a
            href="/app/subscription"
            className="mt-3 inline-block rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white"
          >
            Ver planos de assinatura
          </a>
        </div>
      ) : (
        <div className="space-y-3">
          {r.adminPreview && (
            <p className="rounded-lg bg-violet-500/15 p-2 text-xs text-violet-200">
              Pré-visualização de administrador: vendas públicas desligadas.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <p className="text-3xl font-black">
              {brl(r.amountCents)}
              <span className="text-sm font-normal">/mês</span>
            </p>
            {r.promo && (
              <p className="text-sm">
                <s className="text-white/50">{brl(r.priceCents)}</s>{" "}
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-200">
                  Promoção de lançamento · restam {r.promoLeft}
                </span>
              </p>
            )}
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
            />
            <span>
              Entendo que é uma assinatura adicional de 30 dias, para um número de WhatsApp, paga
              via Pix. O número só é liberado após a confirmação do pagamento e o atendimento pausa
              se não for renovado.
            </span>
          </label>
          <Button
            className="w-full bg-emerald-600 hover:bg-emerald-500"
            disabled={!ack || busy || !!open || !orders.isSuccess}
            onClick={() => void buy()}
          >
            {busy ? "Gerando Pix…" : `${renewal ? "Renovar" : "Assinar"} · ${brl(r.amountCents)}`}
          </Button>
        </div>
      )}
      {open && !sel && (
        <Button variant="outline" className="w-full" onClick={() => setSel(open.orderId)}>
          Acompanhar pedido em andamento
        </Button>
      )}
      {msg && (
        <p role="alert" className="text-sm text-amber-200">
          {msg}
        </p>
      )}
      {o && (
        <div className="space-y-3 rounded-xl border border-white/15 p-4">
          <p className="font-bold">
            {expired ? "Pix expirado" : ORDER_LABEL[o.status] || o.status} · {brl(o.amountCents)}
          </p>
          {o.status === "awaiting_payment" && !expired && (
            <>
              {o.qrImage && (
                <img
                  alt="QR Code Pix"
                  src={"data:image/png;base64," + o.qrImage}
                  className="mx-auto h-48 w-48 rounded bg-white p-2"
                />
              )}
              {o.pix && (
                <>
                  <textarea
                    readOnly
                    value={o.pix}
                    className="w-full rounded bg-black/30 p-2 text-xs"
                  />
                  <Button
                    className="w-full"
                    onClick={() =>
                      void navigator.clipboard.writeText(o.pix!).then(() => setMsg("Pix copiado."))
                    }
                  >
                    Copiar Pix
                  </Button>
                </>
              )}
              <p className="text-xs text-white/70">
                A confirmação é automática. Não gere outro pagamento para este pedido.
              </p>
            </>
          )}
          {expired && (
            <p className="text-sm text-amber-200">
              O prazo terminou. Se você já pagou, aguarde: o pagamento é conferido mesmo após o
              prazo. Não pague de novo.
            </p>
          )}
          {o.status === "paid" && (
            <p className="text-sm text-emerald-300">
              Pagamento confirmado! Seu número está sendo preparado — esta página atualiza sozinha.
            </p>
          )}
          {o.status === "needs_review" && (
            <p className="text-sm text-amber-200">Pedido em conferência. Não pague novamente.</p>
          )}
          <p className="break-all text-[11px] text-white/50">Pedido {o.orderId}</p>
        </div>
      )}
      {!!orders.data?.items.length && (
        <details className="text-xs text-white/70">
          <summary className="cursor-pointer">Meus pedidos</summary>
          {orders.data.items.map((x) => (
            <button
              key={x.orderId}
              type="button"
              onClick={() => setSel(x.orderId)}
              className="mt-1 flex w-full justify-between rounded border border-white/10 p-2"
            >
              <span>
                {dt(x.createdAt)} · {ORDER_LABEL[x.status] || x.status}
              </span>
              <span>{brl(x.amountCents)}</span>
            </button>
          ))}
        </details>
      )}
    </Card>
  );
}

/* ---------------- connection ---------------- */
function Connection({ me }: { me: ProMe }) {
  const t = me.tenant!;
  const cache = useQueryClient();
  const [qr, setQr] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("");
  const status = useQuery({
    queryKey: ["wapro-conn"],
    queryFn: () => waPro<{ conn: string; connected: boolean; phone?: string }>("status"),
    refetchInterval: qr ? 4000 : 30000,
    enabled: t.status === "active" && !t.simulated,
  });
  const connected = status.data?.connected ?? t.connected;
  useEffect(() => {
    if (connected && qr) {
      setQr(null);
      void cache.invalidateQueries({ queryKey: ["wapro-me"] });
    }
  }, [connected, qr, cache]);
  async function getQr() {
    setBusy(true);
    setMsg("");
    try {
      const r = await waPro<{ qr?: string; connected?: boolean }>("qr");
      if (r.connected) {
        setMsg("Já está conectado.");
        void status.refetch();
      } else setQr(r.qr || null);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Tente de novo.");
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    if (
      !confirm(
        "Desconectar este WhatsApp? O assistente para de responder até você ler o QR Code de novo.",
      )
    )
      return;
    setBusy(true);
    try {
      await waPro("logout", {});
      void status.refetch();
      setMsg("Desconectado.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Tente de novo.");
    } finally {
      setBusy(false);
    }
  }
  if (t.simulated)
    return (
      <Card className="p-5 text-sm">
        🧪 Modo de teste: este acesso foi liberado em simulação e nenhum número real foi contratado
        ainda. A conexão por QR Code fica disponível quando a administração liberar o modo real.
      </Card>
    );
  if (t.status !== "active")
    return (
      <Card className="p-5 text-sm">
        {t.status === "suspended"
          ? "Assinatura vencida: renove para reconectar. Suas configurações e conversas estão guardadas."
          : PROV_LABEL[me.provisioning || ""] || "Seu número está sendo preparado."}
      </Card>
    );
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`h-3 w-3 rounded-full ${connected ? "bg-emerald-500" : "bg-red-500"}`} />
        <p className="font-bold">{connected ? "Conectado" : "Desconectado"}</p>
        {(status.data?.phone || t.phone) && (
          <p className="text-sm text-muted-foreground">+{status.data?.phone || t.phone}</p>
        )}
        <Button size="sm" variant="ghost" onClick={() => void status.refetch()}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      {!connected && (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Abra o WhatsApp no celular que vai atender seus clientes.</li>
            <li>
              Toque em <b>Configurações → Aparelhos conectados → Conectar um aparelho</b>.
            </li>
            <li>Aponte a câmera para o QR Code abaixo.</li>
          </ol>
          {qr ? (
            <img
              src={qr}
              alt="QR Code para conectar o WhatsApp"
              className="mx-auto h-64 w-64 rounded-lg bg-white p-2"
            />
          ) : null}
          <Button onClick={() => void getQr()} disabled={busy}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <QrCode className="mr-2 h-4 w-4" />
            )}
            {qr ? "Gerar novo QR Code" : "Mostrar QR Code"}
          </Button>
          {qr && (
            <p className="text-xs text-muted-foreground">
              O código expira em poucos segundos; gere outro se precisar. A tela detecta a conexão
              sozinha.
            </p>
          )}
        </div>
      )}
      {connected && (
        <Button variant="outline" onClick={() => void logout()} disabled={busy}>
          <LogOut className="mr-2 h-4 w-4" />
          Desconectar este WhatsApp
        </Button>
      )}
      {msg && <p className="text-sm text-amber-500">{msg}</p>}
    </Card>
  );
}

/* ---------------- assistant settings ---------------- */
const FIELDS: [keyof ProProfile, string, string, boolean][] = [
  ["company", "Nome da empresa", "Ex.: Mega TV", false],
  ["assistant", "Nome do assistente", "Ex.: Bia", false],
  ["logo", "Link da logo (https://…)", "https://…", false],
  ["hours", "Horário do atendimento humano", "Seg a sáb, 9h às 21h", false],
  ["welcome", "Mensagem de boas-vindas", "Olá! Sou a Bia da Mega TV 😊 Como posso ajudar?", true],
  ["plans", "Planos e preços", "Mensal R$ 35 · Trimestral R$ 90 · 2 telas +R$ 10…", true],
  ["payments", "Formas de pagamento", "Pix na chave …, cartão pelo link …", true],
  ["apps", "Aplicativos e dispositivos", "Smart TV: app X · Android: app Y…", true],
  ["tutorials", "Tutoriais de instalação", "Passo a passo de cada aparelho…", true],
  ["support", "Suporte técnico", "Travando: reinicie o roteador e o app…", true],
  ["faq", "Perguntas frequentes", "P: Tem teste grátis? R: Sim, 4 horas…", true],
  ["rules", "Regras do atendimento", "Não prometer reembolso; teste só 1 por número…", true],
  [
    "human_message",
    "Mensagem ao chamar um atendente",
    "Já chamei alguém da equipe, aguarde um pouquinho!",
    true,
  ],
];
function Assistant({ me }: { me: ProMe }) {
  const cache = useQueryClient();
  const [p, setP] = useState<ProProfile>(me.tenant!.profile || {});
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("");
  async function save() {
    setBusy(true);
    setMsg("");
    try {
      const r = await waPro<{ profile: ProProfile }>("profile", p);
      setP(r.profile);
      setMsg("Salvo! O assistente já usa as novas informações.");
      void cache.invalidateQueries({ queryKey: ["wapro-me"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle(v: boolean) {
    await waPro("ai", { enabled: v }).catch(() => null);
    void cache.invalidateQueries({ queryKey: ["wapro-me"] });
  }
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <div>
          <p className="font-bold">Respostas automáticas</p>
          <p className="text-xs text-muted-foreground">Desligue para responder tudo manualmente.</p>
        </div>
        <Switch checked={me.tenant!.aiEnabled} onCheckedChange={(v) => void toggle(v)} />
      </div>
      <p className="text-sm text-muted-foreground">
        O assistente responde <b>somente</b> com o que estiver aqui. Quando não souber, ele avisa o
        cliente e chama você.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label, ph, long]) => (
          <label key={k} className={`space-y-1 text-sm ${long ? "sm:col-span-2" : ""}`}>
            <span className="font-medium">{label}</span>
            {long ? (
              <Textarea
                rows={k === "faq" || k === "tutorials" ? 6 : 3}
                placeholder={ph}
                value={p[k] || ""}
                onChange={(e) => setP({ ...p, [k]: e.target.value })}
              />
            ) : (
              <Input
                placeholder={ph}
                value={p[k] || ""}
                onChange={(e) => setP({ ...p, [k]: e.target.value })}
              />
            )}
          </label>
        ))}
        <label className="space-y-1 text-sm">
          <span className="font-medium">Tom de voz</span>
          <select
            className="w-full rounded-md border bg-background p-2"
            value={p.tone || "amigavel"}
            onChange={(e) => setP({ ...p, tone: e.target.value })}
          >
            <option value="amigavel">Amigável</option>
            <option value="profissional">Profissional</option>
            <option value="descontraido">Descontraído</option>
          </select>
        </label>
      </div>
      <Button onClick={() => void save()} disabled={busy}>
        {busy ? "Salvando…" : "Salvar assistente"}
      </Button>
      {msg && <p className="text-sm text-emerald-600">{msg}</p>}
    </Card>
  );
}

/* ---------------- CRM ---------------- */
const LEADS = ["novo", "interessado", "cliente", "inativo", "perdido"];
function Inbox({ me }: { me: ProMe }) {
  const [q, setQ] = useState(""),
    [filter, setFilter] = useState("all"),
    [wa, setWa] = useState(""),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [tagInput, setTagInput] = useState("");
  const chats = useQuery({
    queryKey: ["wapro-chats", q, filter],
    queryFn: () => waPro<{ items: ProChat[] }>(`chats?q=${encodeURIComponent(q)}&filter=${filter}`),
    refetchInterval: 8000,
  });
  const thread = useQuery({
    queryKey: ["wapro-msgs", wa],
    queryFn: () => waPro<{ items: ProMessage[]; chat: ProChat }>("messages?wa=" + wa),
    enabled: !!wa,
    refetchInterval: 5000,
  });
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [thread.data?.items.length]);
  const chat = thread.data?.chat;
  const tags: string[] = (() => {
    try {
      return JSON.parse(chat?.tags || "[]");
    } catch {
      return [];
    }
  })();
  async function patch(body: Record<string, unknown>) {
    await waPro("chat", { wa, ...body }).catch(() => null);
    void thread.refetch();
    void chats.refetch();
  }
  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await waPro("send", { wa, text });
      setText("");
      void thread.refetch();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Não enviado.");
    } finally {
      setBusy(false);
    }
  }
  const live = me.tenant!.status === "active" && !me.tenant!.simulated;
  return (
    <div className="grid h-[70vh] min-h-[480px] overflow-hidden rounded-xl border border-white/10 bg-[#0b141a] text-[#e9edef] md:grid-cols-[320px_1fr]">
      <aside
        className={`flex flex-col border-r border-white/10 bg-[#111b21] ${wa ? "hidden md:flex" : "flex"}`}
      >
        <div className="space-y-2 p-3">
          <div className="flex items-center gap-2 rounded-lg bg-[#202c33] px-3">
            <Search className="h-4 w-4 text-white/50" />
            <input
              className="w-full bg-transparent py-2 text-sm outline-none"
              placeholder="Buscar nome, número ou etiqueta"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="flex gap-1 text-xs">
            {[
              ["all", "Todas"],
              ["unread", "Não lidas"],
              ["human", "Humano"],
              ["ai", "IA"],
            ].map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-full px-3 py-1 ${filter === k ? "bg-emerald-700 text-white" : "bg-[#202c33] text-white/70"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {chats.data?.items.length === 0 && (
            <p className="p-4 text-sm text-white/50">Nenhuma conversa ainda.</p>
          )}
          {chats.data?.items.map((c) => (
            <button
              key={c.wa_id}
              type="button"
              onClick={() => setWa(c.wa_id)}
              className={`flex w-full gap-3 border-b border-white/5 px-3 py-3 text-left hover:bg-[#202c33] ${wa === c.wa_id ? "bg-[#2a3942]" : ""}`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#6a7175]">
                <UserRound className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2">
                  <span className="truncate font-medium">{c.name || "+" + c.wa_id}</span>
                  <span className="text-[11px] text-white/50">
                    {hm(Math.max(c.last_in_ms || 0, c.last_out_ms || 0))}
                  </span>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-white/60">
                    {c.mode === "human" ? "🙋 " : "🤖 "}
                    {c.last_text}
                  </span>
                  {c.unread > 0 && (
                    <span className="rounded-full bg-emerald-500 px-1.5 text-[11px] text-black">
                      {c.unread}
                    </span>
                  )}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      <section className={`flex min-w-0 flex-col ${wa ? "flex" : "hidden md:flex"}`}>
        {!wa ? (
          <div className="m-auto p-6 text-center text-sm text-white/50">
            <MessageSquare className="mx-auto mb-2 h-10 w-10" />
            Selecione uma conversa
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-center gap-2 bg-[#202c33] px-3 py-2">
              <button type="button" className="md:hidden" onClick={() => setWa("")}>
                ←
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{chat?.name || "+" + wa}</p>
                <p className="text-xs text-white/60">
                  +{wa}
                  {chat?.opted_out ? " · não recebe automáticas" : ""}
                </p>
              </div>
              <select
                className="rounded bg-[#111b21] p-1 text-xs"
                value={chat?.lead_status || "novo"}
                onChange={(e) => void patch({ lead_status: e.target.value })}
              >
                {LEADS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant={chat?.mode === "human" ? "default" : "secondary"}
                onClick={() => void patch({ mode: chat?.mode === "human" ? "bot" : "human" })}
              >
                {chat?.mode === "human" ? (
                  <>
                    <Bot className="mr-1 h-4 w-4" />
                    Devolver à IA
                  </>
                ) : (
                  <>
                    <UserRound className="mr-1 h-4 w-4" />
                    Assumir
                  </>
                )}
              </Button>
            </header>
            <div className="flex flex-wrap items-center gap-1 border-b border-white/5 bg-[#111b21] px-3 py-1.5 text-xs">
              {tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  title="Remover"
                  onClick={() => void patch({ tags: tags.filter((x) => x !== t) })}
                  className="rounded-full bg-emerald-900 px-2 py-0.5"
                >
                  #{t} ×
                </button>
              ))}
              <input
                className="w-28 bg-transparent outline-none"
                placeholder="+ etiqueta"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && tagInput.trim()) {
                    void patch({ tags: [...tags, tagInput.trim()] });
                    setTagInput("");
                  }
                }}
              />
              <input
                className="ml-auto min-w-0 flex-1 bg-transparent text-right outline-none"
                placeholder="Nota interna…"
                defaultValue={chat?.notes || ""}
                key={wa + (chat?.notes || "")}
                onBlur={(e) => {
                  if (e.target.value !== (chat?.notes || "")) void patch({ notes: e.target.value });
                }}
              />
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
              {thread.data?.items.map((m, i) => (
                <div key={i} className={`flex ${m.dir === "in" ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-1.5 text-sm ${m.dir === "in" ? "bg-[#202c33]" : m.dir === "agent" ? "bg-[#005c4b]" : "bg-[#103629]"}`}
                  >
                    {m.dir === "out" && (
                      <span className="block text-[10px] text-emerald-300">🤖 Assistente</span>
                    )}
                    {m.text}
                    <span className="ml-2 align-bottom text-[10px] text-white/50">
                      {hm(m.created_ms)}
                    </span>
                  </div>
                </div>
              ))}
              <div ref={bottom} />
            </div>
            <footer className="flex gap-2 bg-[#202c33] p-2">
              <textarea
                rows={1}
                className="flex-1 resize-none rounded-lg bg-[#2a3942] px-3 py-2 text-sm outline-none"
                placeholder={
                  live ? "Digite uma mensagem (a IA pausa nesta conversa)" : "Indisponível"
                }
                disabled={!live}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <Button
                size="icon"
                className="bg-emerald-600"
                disabled={!live || busy || !text.trim()}
                onClick={() => void send()}
              >
                <Send className="h-4 w-4" />
              </Button>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}

/* ---------------- page ---------------- */
export function WhatsAppProPanel() {
  const me = useQuery({
    queryKey: ["wapro-me"],
    queryFn: () => waPro<ProMe>("me"),
    refetchInterval: (q) => (q.state.data?.tenant?.status === "active" ? 60000 : 10000),
    retry: 1,
  });
  if (me.isLoading) return <p className="p-6 text-sm text-muted-foreground">Carregando…</p>;
  if (me.isError)
    return (
      <Card className="p-5 text-sm">
        {me.error instanceof Error ? me.error.message : "Indisponível agora."}
      </Card>
    );
  const d = me.data!;
  const t = d.tenant;
  if (!t && d.provisioning && d.provisioning !== "done")
    return (
      <Card className="space-y-2 border-emerald-500/30 p-5">
        <p className="text-lg font-black">✅ Pagamento confirmado!</p>
        <p className="text-sm text-muted-foreground">
          {PROV_LABEL[d.provisioning] || "Seu número está sendo preparado."} Você será avisado assim
          que estiver pronto para conectar. Não é preciso pagar de novo.
        </p>
      </Card>
    );
  if (!t) return <Checkout renewal={false} />;
  const days = t.paidUntil ? Math.ceil((t.paidUntil - Date.now()) / 86400000) : null;
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-4 border-emerald-500/30 bg-gradient-to-r from-slate-950 to-emerald-950/50 p-4 text-white">
        {t.profile.logo ? (
          <img
            src={t.profile.logo}
            alt=""
            className="h-12 w-12 rounded-full bg-white object-contain"
          />
        ) : (
          <Smartphone className="h-10 w-10 text-emerald-400" />
        )}
        <div className="flex-1">
          <p className="text-lg font-black">{t.profile.company || "WhatsApp IA PRO"}</p>
          <p className="text-xs text-white/70">
            {t.status === "active"
              ? `Ativo até ${dt(t.paidUntil)}${days !== null && days <= 5 ? ` · vence em ${days} dia(s)` : ""}`
              : t.status === "suspended"
                ? "Vencido · renove para reativar"
                : PROV_LABEL[d.provisioning || ""] || "Preparando"}
            {t.simulated ? " · modo teste" : ""}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-xs">
          {[
            ["Conversas", d.stats.chats],
            ["Aguardando você", d.stats.waiting],
            ["Respostas IA (30d)", d.stats.msgsOut],
          ].map(([l, v]) => (
            <div key={l as string}>
              <p className="text-xl font-black">{v}</p>
              <p className="text-white/60">{l}</p>
            </div>
          ))}
        </div>
      </Card>
      <Tabs defaultValue={t.connected ? "inbox" : "conn"}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="conn">
            <Smartphone className="mr-1 h-4 w-4" />
            Conexão
          </TabsTrigger>
          <TabsTrigger value="inbox">
            <MessageSquare className="mr-1 h-4 w-4" />
            Atendimento
          </TabsTrigger>
          <TabsTrigger value="ai">
            <Settings2 className="mr-1 h-4 w-4" />
            Assistente
          </TabsTrigger>
          <TabsTrigger value="plan">Assinatura</TabsTrigger>
        </TabsList>
        <TabsContent value="conn">
          <Connection me={d} />
        </TabsContent>
        <TabsContent value="inbox">
          <Inbox me={d} />
        </TabsContent>
        <TabsContent value="ai">
          <Assistant me={d} />
        </TabsContent>
        <TabsContent value="plan">
          <Checkout renewal />
        </TabsContent>
      </Tabs>
    </div>
  );
}
