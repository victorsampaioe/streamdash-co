import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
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
import { FEATURED_APPS } from "@/components/i18n/localized-home";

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
              Conheça nossas ferramentas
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
              Assinar agora por R$ 15
            </button>
            <p className="-mt-2 text-xs text-slate-400">Pix na hora ou cartão de crédito, você escolhe na próxima tela.</p>
            <p className="max-w-xl text-base leading-7 text-slate-300">
              Tudo o que você precisa para cuidar dos seus servidores e da sua revenda em um só painel. Pagou, liberou: o acesso
              completo abre na hora.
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

      {/* App activation savings */}
      <section
        aria-labelledby="welcome-activations"
        className="rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-[#06261f] via-[#0a1f2b] to-[#071426] p-6 text-white sm:p-8"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-emerald-300">Economia nas ativações</p>
            <h2 id="welcome-activations" className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
              Ative aplicativos IPTV a partir de <span className="text-emerald-300">R$ 8,90</span>
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Assinantes ativam IBO Player, BOB Player, SmartOne e mais de 200 aplicativos direto no painel ou pelo Telegram.
              Pagamento em reais, no Pix, sem cartão internacional e sem pagar em euro.
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3">
          {FEATURED_APPS.map((app) => (
            <div key={app.name} className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/[.05] p-3 text-center">
              <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5">
                <img src={app.logo} alt={app.name} width={48} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={(e) => { e.currentTarget.style.display = "none"; }} />
              </span>
              <p className="mt-2 text-[11px] font-bold leading-tight sm:text-xs">{app.name}</p>
              <p className="mt-1 text-base font-black tabular-nums text-emerald-300 sm:text-lg">{app.price}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-400">
          Ativação liberada para assinantes. A licença de cada aplicativo é paga à parte, pelo Pix, e não inclui canais, filmes ou séries.
        </p>
      </section>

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
