import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  CreditCard,
  Globe,
  MessageCircle,
  Palette,
  QrCode,
  Send,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { PixDialog } from "@/components/payments/pix-dialog";
import { CardReturnWatcher } from "@/components/payments/card-return-watcher";
import { PublicActivationCatalog } from "@/components/public-activation-catalog";
import { WelcomeDemoIntro, WelcomeOptionalWhatsApp } from "./welcome-demo-intro";
import { WhatsAppConversion } from "./whatsapp-conversion";
import {
  STREAM_MONITOR_COMMUNITY_TELEGRAM,
  STREAM_MONITOR_SUPPORT_TELEGRAM,
} from "@/components/subscription/new-user-telegram-support";
import { createCardCheckout, createPixPayment } from "@/lib/mercadopago.functions";
import { FIRST_MONTH_OFFER } from "@/lib/first-month-offer";
import { formatBRL } from "@/lib/payments";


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
    <section id="welcome-art-demo" aria-labelledby="welcome-art-title" className="scroll-mt-4 relative isolate overflow-hidden rounded-[28px] border border-sky-400/30 bg-gradient-to-br from-[#102849] via-[#0b1930] to-[#071120] p-4 text-white shadow-xl sm:p-8">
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
  { icon: Smartphone, title: "Ativação de aplicativos", text: "Consulte licenças e acompanhe os pedidos." },
  { icon: Palette, title: "Vitrines de banners", text: "Crie artes e divulgue sua marca." },
  { icon: CreditCard, title: "Carteira de saldo", text: "Use saldo para agilizar suas ativações." },
  { icon: MessageCircle, title: "Ativações pelo WhatsApp", text: "Consulte preços e solicite pedidos em uma conversa." },
];

/**
 * First screen for accounts that never paid: presents the tools and the
 * R$ 15 monthly plan with Pix or card. The price shown here is display only;
 * the server applies it (first-month-offer.server.ts). Once the payment is
 * approved the subscription becomes active and the whole panel unlocks.
 */
export function WelcomeOffer() {
  const queryClient = useQueryClient();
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
    if (loading !== null) return;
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

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-14 text-foreground sm:space-y-8" data-testid="welcome-offer">
      <CardReturnWatcher onPaid={unlock} />

      <WelcomeDemoIntro newAccount activationHref="#welcome-activation-demo" bannersHref="#welcome-art-demo" subscriptionHref="#welcome-subscription" onPayPix={payWithPix} pixBusy={loading!==null}/>
      <WelcomeOptionalWhatsApp renderConnection={close=><WhatsAppConversion embedded onSkip={close}/>}/>

      <section id="welcome-activation-demo" aria-labelledby="welcome-activations" className="scroll-mt-4 space-y-4 rounded-3xl border border-sky-400/30 bg-card/70 p-4 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-400"><Smartphone className="h-6 w-6"/></span><div><h2 id="welcome-activations" className="text-xl font-black tracking-tight sm:text-2xl">Demonstração · Ativação de aplicativos</h2><p className="mt-1 text-sm text-muted-foreground">Pesquise o aplicativo e consulte o preço real da licença. Veja as opções de ativação pelo painel, Pix e carteira. Você não precisa assinar para conhecer o catálogo.</p></div></div>
        <PublicActivationCatalog demo compact/>
      </section>
      
      <WelcomeArtDemo onSubscribe={payWithPix} busy={loading !== null} />

      {/* Tools */}
      <section aria-labelledby="welcome-tools" className="space-y-5">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Tudo isso liberado com sua assinatura</p>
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
      <section id="welcome-subscription" className="scroll-mt-4 rounded-3xl border border-primary/25 bg-primary/10 p-6 text-center sm:p-8">
        <Globe className="mx-auto h-8 w-8 text-primary" />
        <h2 className="mt-3 text-xl font-black sm:text-2xl">Libere o painel por {price}/mês</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
          Ative a assinatura por 30 dias. As ferramentas são liberadas após a confirmação do pagamento. A licença dos aplicativos é paga à parte.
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
