import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  CreditCard,
  Globe,
  Loader2,
  MessageCircle,
  Palette,
  QrCode,
  Radar,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { PixDialog } from "@/components/payments/pix-dialog";
import { CardReturnWatcher } from "@/components/payments/card-return-watcher";
import { OfficialBrandMark } from "@/components/vitrine/football-model-gallery";
import {
  STREAM_MONITOR_COMMUNITY_TELEGRAM,
  STREAM_MONITOR_SUPPORT_TELEGRAM,
} from "@/components/subscription/new-user-telegram-support";
import { createCardCheckout, createPixPayment } from "@/lib/mercadopago.functions";
import { FIRST_MONTH_OFFER } from "@/lib/first-month-offer";
import { formatBRL } from "@/lib/payments";
import { ActivationSavings } from "@/components/subscription/activation-savings";
import { loadCatalog } from "@/components/public-activation-catalog";

const ART_EXAMPLES = [
  { title: "Futebol · Jogos do dia", category: "Futebol", src: "/home-media/football-blue.webp", accent: "border-sky-400/35", description: "Programação, horários e confrontos." },
  { title: "Futebol · Destaques", category: "Futebol", src: "/home-media/football-red.webp", accent: "border-red-400/35", description: "Destaques com identidade visual." },
  { title: "Agenda de basquete", category: "Basquete", src: "https://streammonitor-welcome-arts.victorsampaio133.workers.dev/arts/basquete", fallback: "/examples/demo-basquete.jpg", accent: "border-indigo-400/35", description: "Artes com a programação de jogos." },
  { title: "Filmes e séries", category: "Cinema", src: "https://streammonitor-welcome-arts.victorsampaio133.workers.dev/arts/filmes", fallback: "/examples/vitrine-banner-lancamento-20261115.jpg", accent: "border-amber-400/35", description: "Vitrines com capa e sinopse." },
  { title: "Agenda de lutas", category: "UFC", src: "/home-media/ufc.webp", accent: "border-rose-400/35", description: "Card e luta principal em destaque." },
  { title: "Arena Futebol", category: "Futebol", src: "/examples/demo-arena-roxa.jpg", accent: "border-violet-400/35", description: "Mais opções de modelos e cores." },
] as const;

function WelcomeArtDemo({ onSubscribe, busy }: { onSubscribe: () => void; busy: boolean }) {
  const [expanded, setExpanded] = useState<(typeof ART_EXAMPLES)[number] | null>(null);
  return (
    <section id="welcome-art-demo" aria-labelledby="welcome-art-title" className="relative isolate overflow-hidden rounded-[28px] border border-sky-400/30 bg-gradient-to-br from-[#102849] via-[#0b1930] to-[#071120] p-4 text-white shadow-xl sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl" />
      <div className="relative">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-200"><Sparkles className="h-4 w-4" /> Demonstração das artes</span>
          <h2 id="welcome-art-title" className="mt-3 text-2xl font-black leading-tight tracking-tight sm:text-4xl">Sua marca em <span className="text-cyan-300">artes profissionais</span></h2>
          <p className="mt-3 text-sm leading-6 text-slate-300 sm:text-base">Além das ativações de aplicativos, assinantes podem criar artes de futebol, basquete, UFC, filmes e séries com sua própria logo e contato. Conheça alguns modelos.</p>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3">
          {ART_EXAMPLES.map((art) => (
            <button key={art.src} type="button" onClick={() => setExpanded(art)} aria-label={"Ampliar exemplo: " + art.title} className={"group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-slate-950/55 p-2 text-left transition hover:border-cyan-300/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 sm:p-3 " + art.accent}>
              <div className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-xl bg-[#050c18]">
                <img src={art.src} onError={e => { if ("fallback" in art && !e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback = "1"; e.currentTarget.src = art.fallback; } }} alt={"Exemplo ilustrativo de " + art.title} width={432} height={540} loading="lazy" decoding="async" className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
                <span className="absolute bottom-2 right-2 rounded-md bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-white">Ampliar</span>
              </div>
              <div className="flex-1 px-1 pb-1 pt-3 sm:px-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">{art.category}</p>
                <h3 className="mt-1 text-sm font-black leading-tight sm:text-base">{art.title}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-400">{art.description}</p>
              </div>
            </button>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-200 sm:text-sm">
          {["Sua logo e WhatsApp", "Artes em alta resolução", "Download e compartilhamento"].map(item => <span key={item} className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />{item}</span>)}
        </div>
        <p className="mx-auto mt-4 max-w-xl text-center text-xs leading-5 text-slate-400">Exemplos ilustrativos de modelos, não programação atual nem oferta de acesso a transmissões ou filmes. A criação e personalização são liberadas com a assinatura.</p>
        <div className="mt-5 flex justify-center">
          <button type="button" onClick={onSubscribe} disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-300 disabled:opacity-60 sm:w-auto"><Palette className="h-5 w-5" /> Quero liberar as artes e ferramentas</button>
        </div>
      </div>
      <Dialog open={expanded !== null} onOpenChange={open => { if (!open) setExpanded(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{expanded?.title} · Demonstração</DialogTitle></DialogHeader>
          {expanded && <img key={expanded.src} src={expanded.src} onError={e => { if ("fallback" in expanded && !e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback = "1"; e.currentTarget.src = expanded.fallback; } }} alt={"Exemplo ilustrativo de " + expanded.title} className="mx-auto max-h-[75dvh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </section>
  );
}

const TOOLS = [
  { icon: Activity, title: "Monitoramento 24 horas", text: "DNS, disponibilidade e latência dos seus servidores, verificados sem parar." },
  { icon: Bell, title: "Alertas no Telegram", text: "Saiba que caiu antes do cliente reclamar, com aviso de volta ao normal." },
  { icon: Radar, title: "Radar de falhas e DNS", text: "Veja quedas e bloqueios de DNS no Brasil em tempo real." },
  { icon: ShieldCheck, title: "Diagnóstico inteligente", text: "Descubra se o problema é o servidor, o DNS ou a internet do cliente." },
  { icon: Smartphone, title: "Ativação de aplicativos", text: "Ative IBO Player, BOB Player, SmartOne e outros direto pelo painel." },
  { icon: Palette, title: "Artes e vitrines", text: "Artes prontas de futebol, UFC, banners de filmes e artes com IA." },
  { icon: Store, title: "Sua página de revenda", text: "Página própria com sua marca para divulgar planos e status." },
  { icon: BarChart3, title: "Ranking e performance", text: "Compare a estabilidade dos servidores e acompanhe o histórico." },
];

/**
 * First screen for accounts that never paid: presents the tools and the
 * R$ 15 first month with Pix or card. The price shown here is display only;
 * the server applies it (first-month-offer.server.ts). Once the payment is
 * approved the subscription becomes active and the whole panel unlocks.
 */
export function WelcomeOffer() {
  const queryClient = useQueryClient();
  const catalog = useQuery({queryKey:["public-activation-catalog"],queryFn:loadCatalog,enabled:typeof window!=="undefined",staleTime:30000,retry:1});
  const createPix = useServerFn(createPixPayment);
  const startCard = useServerFn(createCardCheckout);
  const [openPlan, setOpenPlan] = useState<string | null>(null);
  const [pix, setPix] = useState<Awaited<ReturnType<typeof createPixPayment>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<"pix" | "card" | null>(null);

  async function unlock() {
    setOpenPlan(null);
    setPix(null);
    toast.success("Pagamento confirmado! Todas as ferramentas foram liberadas.");
    await queryClient.invalidateQueries({ queryKey: ["subscription"] });
    await queryClient.invalidateQueries({ queryKey: ["native-subscription-access"] });
    // The outer premium gate keeps its own entitlement check; refresh it so the panel unlocks at once.
    await queryClient.invalidateQueries({ queryKey: ["premium-vitrine-access"] });
  }

  async function payWithPix() {
    setLoading("pix");
    setOpenPlan("monthly");
    setPix(null);
    setError(null);
    try {
      const res = await createPix({ data: { plan: "monthly" } });
      if (res.creditOnly) {
        await unlock();
        return;
      }
      setPix(res);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Não foi possível gerar o Pix.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(null);
    }
  }

  async function payWithCard() {
    setLoading("card");
    try {
      const res = await startCard({ data: { plan: "monthly", returnPath: "/app" } });
      window.location.assign(res.checkoutUrl);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir o pagamento com cartão.");
      setLoading(null);
    }
  }

  const price = formatBRL(FIRST_MONTH_OFFER.priceCents);
  const regular = formatBRL(FIRST_MONTH_OFFER.regularCents);

  return (
    <div className="mx-auto max-w-6xl space-y-10 pb-14 text-foreground" data-testid="welcome-offer">
      <CardReturnWatcher onPaid={unlock} />

      {/* Hero + offer */}
      <section className="relative isolate overflow-hidden rounded-[28px] border border-sky-400/30 bg-gradient-to-br from-[#0f2c55] via-[#0a1a33] to-[#050d1c] p-6 text-white shadow-[0_30px_80px_rgba(14,60,150,.35)] sm:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-blue-600/25 blur-3xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.25fr_1fr]">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <OfficialBrandMark className="h-12 w-12 shrink-0" />
              <span className="text-xl font-extrabold tracking-tight">
                Stream<span className="text-cyan-400">Monitor</span>
              </span>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-[.14em] text-cyan-200">
              <Sparkles className="h-4 w-4" /> Bem-vindo! Sua conta foi criada
            </span>
            <h1 className="text-3xl font-black leading-[1.08] tracking-tight sm:text-5xl">
              Economize nas ativações da sua revenda
              <span className="mt-1 block bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                no primeiro mês por {price}.
              </span>
            </h1>
            <button
              type="button"
              onClick={payWithPix}
              disabled={loading !== null}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-emerald-500 px-5 text-base font-extrabold sm:text-lg text-emerald-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 disabled:opacity-60 sm:w-auto"
            >
              {loading === "pix" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
              Assinar agora por {price}
            </button>
            <p className="-mt-2 text-xs text-slate-400">Oferta para novos elegíveis. Depois, {regular}/mês. Licenças pagas à parte.</p>
            <p className="max-w-xl text-base leading-7 text-slate-300">
              Consulte os preços de revenda, compare com seu fornecedor e veja quanto pode economizar. Além das ativações, sua assinatura libera artes, vitrines e monitoramento.
            </p>
            <ul className="grid gap-2 text-sm text-slate-200 sm:grid-cols-2">
              {["Acesso completo por 30 dias", "Liberação automática após o pagamento", "Pix ou cartão de crédito", "Sem renovação automática"].map(
                (item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> {item}
                  </li>
                ),
              )}
            </ul>
          </div>

          <div className="rounded-3xl border border-white/15 bg-white/[.06] p-6 backdrop-blur-sm sm:p-7">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">Oferta de boas-vindas</p>
            <p className="mt-3 text-sm text-slate-300">Primeiro mês</p>
            <div className="flex items-end gap-2">
              <span className="text-6xl font-black tabular-nums tracking-tight sm:text-7xl">{price}</span>
            </div>
            <p className="mt-2 text-sm text-slate-300">
              Depois, <strong className="text-white">{regular}/mês</strong>. Você só renova se quiser.
            </p>
            <div className="mt-6 grid gap-3">
              <button
                type="button"
                onClick={payWithPix}
                disabled={loading !== null}
                className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 text-base font-extrabold text-emerald-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {loading === "pix" ? <Loader2 className="h-5 w-5 animate-spin" /> : <QrCode className="h-5 w-5" />}
                Pagar {price} com Pix
              </button>
              <button
                type="button"
                onClick={payWithCard}
                disabled={loading !== null}
                className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-5 text-base font-bold text-white transition hover:bg-white/20 disabled:opacity-60"
              >
                {loading === "card" ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
                Pagar com cartão de crédito
              </button>
            </div>
            <p className="mt-4 text-center text-xs leading-5 text-slate-400">
              Pagamento processado pelo Mercado Pago. Oferta válida no primeiro mês para quem ainda não assinou.
            </p>
          </div>
        </div>
      </section>

      <ActivationSavings apps={catalog.data??[]} onSubscribe={payWithPix} busy={loading!==null} />
      {/* App activation savings */}
      <section
        aria-labelledby="welcome-activations"
        className="rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-[#06261f] via-[#0a1f2b] to-[#071426] p-6 text-white sm:p-8"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-emerald-300">Economia nas ativações</p>
            <h2 id="welcome-activations" className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
              Confira os preços de <span className="text-emerald-300">revenda</span>
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Assinantes ativam IBO Player, BOB Player, SmartOne e mais de 200 aplicativos pelo painel, Telegram ou WhatsApp com nossa inteligência artificial.
              Pagamento em reais, no Pix, sem cartão internacional e sem pagar em euro.
            </p>
          </div>
        </div>
        <div id="welcome-activation-channels" className="mt-6 rounded-2xl border border-emerald-400/25 bg-slate-950/40 p-3 sm:p-5">
          <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300"><Sparkles className="h-4 w-4 shrink-0" /> Tecnologia Stream Monitor</p>
          <h3 className="mt-2 text-xl font-black leading-tight sm:text-2xl">Ative seus apps de duas maneiras, direto na conversa.</h3>
          <p className="mt-2 text-sm leading-6 text-slate-300">Escolha Telegram ou WhatsApp. Nossa inteligência artificial facilita a consulta de preços, a geração do Pix e o acompanhamento das ativações, sem precisar abrir o painel a cada pedido.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <article className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-4">
              <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300"><Send className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-sky-300">Opção 01</p><h4 className="text-lg font-black">Telegram</h4></div></div>
              <p className="mt-3 text-sm leading-6 text-slate-200">Consulte aplicativos, solicite ativações e acompanhe seus pedidos pelo Telegram.</p>
            </article>
            <article className="relative overflow-hidden rounded-xl border border-emerald-400/50 bg-gradient-to-br from-emerald-500/15 to-emerald-950/30 p-4 shadow-[0_0_24px_rgba(16,185,129,.10)]">
              <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300"><MessageCircle className="h-6 w-6" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Opção 02 · Diferencial</p><h4 className="text-lg font-black">WhatsApp com IA</h4></div></div>
              <p className="mt-3 text-sm leading-6 text-slate-200">Converse com nossa assistente 24 horas, consulte preços, solicite a ativação e pague pelo Pix direto no WhatsApp.</p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-xs font-bold text-emerald-200"><Sparkles className="h-3.5 w-3.5" /> Inteligência artificial integrada</span>
            </article>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-400">Um diferencial do Stream Monitor para tornar suas ativações mais práticas. O painel continua disponível e as condições de assinatura e de pagamento das licenças permanecem as mesmas.</p>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3">
          {(catalog.data??[]).filter(a=>/smartone|ibo player|bob player|9xtream|fun play/i.test(a.name)).slice(0,10).map((app,i) => (
            <div key={app.name+i} className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/[.05] p-3 text-center">
              <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5">
                <img src={app.logoUrl??undefined} alt={app.name} width={48} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={(e) => { e.currentTarget.style.display = "none"; }} />
              </span>
              <p className="mt-2 text-[11px] font-bold leading-tight sm:text-xs">{app.name}</p>
              <p className="mt-1 text-base font-black tabular-nums text-emerald-300 sm:text-lg">{formatBRL(app.priceCents)}</p>
            </div>
          ))}
        </div>
        <a href="/ativacao-de-aplicativos" className="mt-4 inline-block font-bold text-emerald-300 underline">Ver catálogo completo e preços atuais</a>
        <p className="mt-4 text-xs leading-5 text-slate-400">
          Ativação liberada para assinantes. A licença de cada aplicativo é paga à parte, pelo Pix, e não inclui canais, filmes ou séries.
        </p>
      </section>

      <WelcomeArtDemo onSubscribe={payWithPix} busy={loading !== null} />

      {/* Tools */}
      <section aria-labelledby="welcome-tools" className="space-y-5">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Tudo isso liberado no seu primeiro mês</p>
          <h2 id="welcome-tools" className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
            O que você ganha com o Stream Monitor
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-2xl border border-border/70 bg-card/60 p-5 transition hover:border-primary/50">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-bold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Closing CTA */}
      <section className="rounded-3xl border border-primary/25 bg-primary/10 p-6 text-center sm:p-8">
        <Globe className="mx-auto h-8 w-8 text-primary" />
        <h2 className="mt-3 text-xl font-black sm:text-2xl">Comece hoje por {price}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
          Assim que o pagamento for aprovado, todas as ferramentas aparecem no menu e você já pode cadastrar seus servidores.
        </p>
        <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={payWithPix}
            disabled={loading !== null}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 font-extrabold text-emerald-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <QrCode className="h-5 w-5" /> Pagar com Pix
          </button>
          <button
            type="button"
            onClick={payWithCard}
            disabled={loading !== null}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-background px-6 font-bold hover:bg-muted disabled:opacity-60"
          >
            <CreditCard className="h-5 w-5" /> Pagar com cartão
          </button>
        </div>
      </section>

      {/* Telegram community */}
      <section
        aria-labelledby="welcome-telegram"
        className="relative overflow-hidden rounded-3xl border border-sky-400/35 bg-gradient-to-r from-[#0b2a4a] via-[#0a2140] to-[#081a33] p-6 text-white sm:p-8"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-300">
              <Users className="h-7 w-7" />
            </span>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[.16em] text-sky-300">Comunidade oficial</p>
              <h2 id="welcome-telegram" className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
                Entre no nosso grupo do Telegram
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                Novidades, dicas de uso, promoções e avisos importantes em primeira mão. Lá você também tira dúvidas com a
                gente e com outros revendedores.
              </p>
            </div>
          </div>
          <div className="flex w-full flex-col gap-2.5 md:w-auto">
            <a
              href={STREAM_MONITOR_COMMUNITY_TELEGRAM}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sky-500 px-6 font-extrabold text-white shadow-lg shadow-sky-500/25 transition hover:bg-sky-400"
            >
              <Send className="h-5 w-5" /> Entrar no grupo do Telegram
            </a>
            <a
              href={STREAM_MONITOR_SUPPORT_TELEGRAM}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-sky-300/30 px-5 text-sm font-semibold text-sky-200 transition hover:bg-sky-400/10"
            >
              <MessageCircle className="h-4 w-4" /> Falar com o suporte
            </a>
          </div>
        </div>
      </section>

      <PixDialog
        openPlan={openPlan}
        onClose={() => {
          setOpenPlan(null);
          setPix(null);
          setError(null);
        }}
        pix={pix}
        loading={loading === "pix"}
        error={error}
        onPaid={unlock}
        cardInput={openPlan ? { plan: "monthly", returnPath: "/app" } : null}
      />
    </div>
  );
}
