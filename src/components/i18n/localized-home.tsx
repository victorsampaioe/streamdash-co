import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Globe,
  LineChart,
  Send,
  ShieldCheck,
  UserCheck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocalizedLayout, PaymentNotice } from "@/components/i18n/localized-shell";
import { HOME, PAGE_PATHS, TELEGRAM_BOT, TELEGRAM_CHANNEL } from "@/lib/i18n/public-pages";
import { telegramAlertExample, maintenanceNoticeExample } from "@/assets/alert-examples";

/** Same catalog and prices shown on the Portuguese home page. */
export const FEATURED_APPS = [
  {
    name: "IBO PLAYER",
    price: "R$ 12,70",
    featured: true,
    logo: "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704893631925x176586575932592640_app_1785258747787.jpg",
  },
  {
    name: "BOB PLAYER",
    price: "R$ 12,99",
    featured: false,
    logo: "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704894163703x920138830586853900_app_1785276600409.jpg",
  },
  {
    name: "SMARTONE IPTV",
    price: "R$ 12,99",
    featured: false,
    logo: "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052735413x517835630117172740/SMARTONE%20IPTV.png",
  },
  {
    name: "9XTREAM 4K PLAYER",
    price: "R$ 12,99",
    featured: false,
    logo: "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326312055x149432657602591700/logo%209xtream%204k%20player.png",
  },
  {
    name: "A PLUS PLAYER",
    price: "R$ 8,90",
    featured: false,
    logo: "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051046457x611743274930799900/A%20plus%20Player.png",
  },
];

const FEATURE_ICONS = [Zap, ShieldCheck, Bell, Activity, LineChart];
const CAPABILITY_ICONS = [Globe, Zap, Activity];

export function LocalizedHome({ locale }: { locale: "es" | "en" }) {
  const t = HOME[locale];
  return (
    <LocalizedLayout locale={locale} page="home">
      {/* Hero */}
      <section className="sm-hero relative isolate overflow-hidden border-b border-blue-400/10">
        <div aria-hidden="true" className="sm-hero-grid pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-28 h-[500px] w-[500px] rounded-full bg-blue-500/15 blur-[110px]"
        />
        <div className="relative mx-auto max-w-5xl px-4 pb-14 pt-12 text-center sm:px-8 sm:pb-20 sm:pt-20">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-500/10 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.12em] text-blue-300 sm:text-xs">
            <Activity className="h-4 w-4 shrink-0" /> <span>{t.heroBadge}</span>
          </div>
          <h1 className="mx-auto max-w-[820px] text-[clamp(2.4rem,7vw,4.6rem)] font-black leading-[1.05] tracking-[-.05em]">
            {t.heroTitle}
            <span className="mt-2 block bg-gradient-to-r from-blue-400 via-blue-500 to-cyan-300 bg-clip-text text-transparent">
              {t.heroHighlight}
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-7 text-muted-foreground sm:text-lg sm:leading-8">
            {t.heroText}
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a href="/auth?tab=signup">
              <Button
                size="lg"
                className="h-13 w-full rounded-xl bg-blue-600 px-7 font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-500 sm:w-auto"
              >
                {t.heroCta} <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </a>
            <a href={PAGE_PATHS.resellers[locale]}>
              <Button
                variant="outline"
                size="lg"
                className="h-13 w-full rounded-xl border-blue-300/20 bg-white/[.035] px-6 font-semibold hover:bg-blue-500/10 sm:w-auto"
              >
                {t.heroSecondary}
              </Button>
            </a>
          </div>
          <div className="mx-auto mt-10 grid max-w-xl grid-cols-3 gap-2 border-t border-blue-400/15 pt-6 sm:gap-4">
            {t.capabilities.map((item, i) => {
              const Icon = CAPABILITY_ICONS[i];
              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-blue-400/10 bg-blue-500/[.035] p-3 text-left sm:p-4"
                >
                  <div className="mb-2 flex items-center gap-1.5 text-blue-400">
                    <Icon className="h-4 w-4" />
                    <span className="text-sm font-bold text-foreground">{item.label}</span>
                  </div>
                  <p className="text-[11px] leading-snug text-muted-foreground sm:text-xs">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* App activation */}
      <section
        aria-labelledby="apps-title"
        className="relative isolate overflow-hidden border-b border-blue-400/20 bg-gradient-to-b from-[#050c1c] via-[#0a1e3c] to-[#07152c] py-14 text-white sm:py-20"
      >
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-2 text-xs font-extrabold uppercase tracking-[.16em] text-cyan-200">
              <Zap size={15} /> {t.appsBadge}
            </span>
            <h2
              id="apps-title"
              className="mt-5 text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl"
            >
              {t.appsTitle}{" "}
              <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                {t.appsHighlight}
              </span>
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">{t.appsText}</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {FEATURED_APPS.map((app) => (
              <article
                key={app.name}
                className="flex flex-col rounded-2xl border border-blue-300/20 bg-white/[.045] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-[86px] w-[86px] shrink-0 items-center justify-center rounded-2xl border border-blue-300/20 bg-[#0a1730] p-2">
                    <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-white p-1.5">
                      <img
                        src={app.logo}
                        alt={app.name}
                        width={72}
                        height={72}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    </span>
                  </span>
                  {app.featured && (
                    <span className="rounded-full border border-cyan-300/25 bg-cyan-300/10 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-cyan-200">
                      {t.appsFeatured}
                    </span>
                  )}
                </div>
                <h3 className="mt-5 min-h-12 text-base font-extrabold leading-snug">{app.name}</h3>
                <p className="mt-1 text-xs text-slate-400">{t.appsSubtitle}</p>
                <p className="mt-auto pt-6 text-2xl font-black tracking-tight">{app.price}</p>
              </article>
            ))}
          </div>
          <div className="mt-8 flex flex-col items-center gap-4 text-center">
            <div className="flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={PAGE_PATHS.apps[locale]}
                className="inline-flex min-h-12 w-full max-w-xs items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3 text-sm font-extrabold text-white hover:bg-blue-400 sm:w-auto"
              >
                {t.appsCta} <ArrowRight size={18} />
              </a>
              <a
                href={TELEGRAM_BOT}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 w-full max-w-xs items-center justify-center gap-2 rounded-xl border border-blue-300/35 bg-blue-500/10 px-6 py-3 text-sm font-extrabold text-white hover:bg-blue-500/20 sm:w-auto"
              >
                <Send size={18} /> {t.appsTelegramCta}
              </a>
            </div>
            <p className="text-sm font-semibold text-cyan-200">{t.appsEligibility}</p>
            <p className="max-w-2xl text-xs leading-5 text-slate-400">{t.appsDisclaimer}</p>
          </div>
        </div>
      </section>

      {/* Early alert case */}
      <section
        aria-labelledby="alert-title"
        className="relative overflow-hidden border-b border-blue-400/20 bg-[#061326] py-16 text-white sm:py-24"
      >
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/35 bg-blue-500/10 px-4 py-2 text-xs font-bold uppercase tracking-[.13em] text-blue-200">
              <Bell size={15} /> {t.alertBadge}
            </span>
            <h2
              id="alert-title"
              className="mt-5 text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl"
            >
              {t.alertTitle} <span className="text-blue-400">{t.alertHighlight}</span>
            </h2>
            <p className="mx-auto mt-5 max-w-3xl text-sm leading-7 text-slate-300 sm:text-lg">
              {t.alertText}
            </p>
          </div>
          <div className="mx-auto my-9 flex max-w-4xl flex-col items-center justify-center gap-3 sm:flex-row sm:gap-6">
            <div className="w-full rounded-2xl border border-blue-400/40 bg-blue-500/10 p-5 text-center sm:w-[38%]">
              <p className="text-[11px] font-extrabold uppercase tracking-[.13em] text-blue-200">
                {t.alertOurs}
              </p>
              <p className="mt-2 text-4xl font-black tabular-nums sm:text-5xl">
                06:02<span className="ml-1 text-xl text-blue-200">:07</span>
              </p>
              <p className="mt-2 text-xs text-slate-300">{t.alertOursDate}</p>
            </div>
            <span className="shrink-0 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-cyan-200">
              {t.alertGap}
            </span>
            <div className="w-full rounded-2xl border border-slate-600/50 bg-slate-800/30 p-5 text-center sm:w-[38%]">
              <p className="text-[11px] font-extrabold uppercase tracking-[.13em] text-slate-300">
                {t.alertTheirs}
              </p>
              <p className="mt-2 text-4xl font-black tabular-nums sm:text-5xl">08:38</p>
              <p className="mt-2 text-xs text-slate-300">{t.alertTheirsDate}</p>
            </div>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            {[
              {
                label: t.alertCardOneLabel,
                title: t.alertCardOneTitle,
                time: "06:02:07",
                img: telegramAlertExample,
                alt: t.alertCardOneAlt,
                note: t.alertCardOneNote,
                tall: true,
              },
              {
                label: t.alertCardTwoLabel,
                title: t.alertCardTwoTitle,
                time: "08:38",
                img: maintenanceNoticeExample,
                alt: t.alertCardTwoAlt,
                note: t.alertCardTwoNote,
                tall: false,
              },
            ].map((card) => (
              <article
                key={card.label}
                className="rounded-3xl border border-blue-400/30 bg-[#0a1b34] p-4 sm:p-6"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-blue-300">
                      {card.label}
                    </p>
                    <h3 className="mt-1 text-lg font-extrabold sm:text-xl">{card.title}</h3>
                  </div>
                  <span className="shrink-0 rounded-lg border border-blue-400/40 bg-blue-400/10 px-3 py-1.5 text-sm font-extrabold tabular-nums text-blue-200">
                    {card.time}
                  </span>
                </div>
                {card.img && (
                  <img
                    src={card.img}
                    alt={card.alt}
                    className={
                      "mx-auto w-auto max-w-full rounded-2xl border border-white/10 object-contain " +
                      (card.tall ? "max-h-[600px]" : "max-w-[520px]")
                    }
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <p className="mt-4 text-xs leading-5 text-slate-300">{card.note}</p>
              </article>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-slate-400">{t.alertScreenshotsNote}</p>
        </div>
      </section>

      {/* Testimonial */}
      <section
        aria-labelledby="testimonial-title"
        className="border-b border-blue-400/20 bg-[#071120] py-16 text-white sm:py-20"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="mb-8 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-xs font-extrabold uppercase tracking-widest text-blue-200">
              <UserCheck className="h-4 w-4" /> {t.testimonialBadge}
            </span>
            <h2
              id="testimonial-title"
              className="mt-5 text-3xl font-black tracking-tight sm:text-4xl"
            >
              {t.testimonialTitle} <span className="text-blue-400">{t.testimonialHighlight}</span>
            </h2>
          </div>
          <div className="space-y-3">
            {t.testimonialQuotes.map((quote, i) => (
              <blockquote
                key={quote}
                className={
                  "rounded-2xl rounded-tl-sm border p-4 leading-7 sm:p-5 " +
                  (i === 1
                    ? "border-blue-400/25 bg-blue-500/10 text-lg font-semibold"
                    : "border-white/10 bg-[#18283e] text-base text-slate-100")
                }
              >
                {quote}
              </blockquote>
            ))}
          </div>
          <p className="mt-5 text-xs leading-5 text-slate-400">{t.testimonialNote}</p>
        </div>
      </section>

      {/* Pricing */}
      <section className="mx-auto max-w-md px-4 py-16 sm:py-20">
        <div className="rounded-[28px] border border-blue-400/40 bg-[#061225] p-6 text-white shadow-[0_22px_65px_rgba(25,90,220,.26)] sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-200">
            {t.pricingLabel}
          </p>
          <div className="mt-4 flex items-end gap-2">
            <span className="text-xl font-semibold">R$</span>
            <span className="text-6xl font-black tabular-nums tracking-tight sm:text-7xl">25</span>
            <span className="mb-2 text-2xl font-bold">,00</span>
            <span className="mb-2 text-sm font-semibold text-slate-300">{t.pricingPeriod}</span>
          </div>
          <p className="mt-3 text-sm text-slate-300">{t.pricingText}</p>
          <a href="/auth?tab=signup" className="mt-7 block">
            <Button
              size="lg"
              className="min-h-14 w-full rounded-2xl bg-blue-500 px-4 text-sm font-extrabold text-white hover:bg-blue-400 sm:text-lg"
            >
              {t.pricingCta} <ArrowRight size={20} className="ml-2" />
            </Button>
          </a>
          <p className="mt-3 text-center text-xs leading-5 text-slate-400">{t.pricingNote}</p>
        </div>
      </section>

      <PaymentNotice locale={locale} />

      {/* Solutions */}
      <section
        aria-labelledby="solutions-title"
        className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
      >
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">
          {t.solutionsEyebrow}
        </p>
        <h2 id="solutions-title" className="text-3xl font-bold">
          {t.solutionsTitle}
        </h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">{t.solutionsText}</p>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {t.solutions.map((s) => (
            <a
              key={s.key}
              href={PAGE_PATHS[s.key][locale]}
              className="rounded-2xl border border-border/70 bg-card/50 p-6 transition-colors hover:border-primary/60"
            >
              <h3 className="mb-2 text-xl font-bold">{s.title}</h3>
              <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              <span className="font-medium text-primary">{s.cta}</span>
            </a>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="mb-12 text-center text-3xl font-bold">{t.featuresTitle}</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {t.features.map((f, i) => {
            const Icon = FEATURE_ICONS[i] ?? CheckCircle2;
            return (
              <div key={f.title} className="rounded-2xl border border-border/60 bg-card/40 p-6">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mb-2 font-bold">{f.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ */}
      <section
        className="mx-auto max-w-4xl border-t border-border/60 px-4 py-16 sm:px-6 sm:py-20"
        itemScope
        itemType="https://schema.org/FAQPage"
      >
        <h2 className="mb-12 text-center text-3xl font-bold text-primary">{t.faqTitle}</h2>
        <div className="space-y-6">
          {t.faq.map(([q, a]) => (
            <div
              key={q}
              itemScope
              itemProp="mainEntity"
              itemType="https://schema.org/Question"
              className="rounded-2xl border border-border/60 bg-card/40 p-6"
            >
              <h3 itemProp="name" className="mb-2 font-bold">
                {q}
              </h3>
              <div itemScope itemProp="acceptedAnswer" itemType="https://schema.org/Answer">
                <p itemProp="text" className="text-sm leading-relaxed text-muted-foreground">
                  {a}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative isolate overflow-hidden border-y border-blue-500/15 bg-[#071225]">
        <div className="relative mx-auto max-w-5xl px-5 py-16 text-center sm:px-8 sm:py-24">
          <h2 className="mx-auto max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            {t.ctaTitle} <span className="text-blue-400">{t.ctaHighlight}</span>
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            {t.ctaText}
          </p>
          <div className="mx-auto mt-9 flex w-full max-w-md flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
            <a href="/auth?tab=signup" className="w-full sm:w-auto">
              <Button
                size="lg"
                className="h-12 w-full rounded-xl bg-blue-600 px-8 font-semibold text-white hover:bg-blue-500 sm:w-auto"
              >
                {t.ctaPrimary} <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </a>
            <a
              href={TELEGRAM_CHANNEL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto"
            >
              <Button
                size="lg"
                variant="outline"
                className="h-12 w-full rounded-xl border-blue-300/30 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <Send className="mr-2 h-4 w-4" /> {t.ctaSecondary}
              </Button>
            </a>
          </div>
        </div>
      </section>
    </LocalizedLayout>
  );
}
