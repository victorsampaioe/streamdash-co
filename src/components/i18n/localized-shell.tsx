import type { ReactNode } from "react";
import { Activity, ArrowRight, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { CHROME, PAGE_PATHS, TELEGRAM_CHANNEL, type PageKey } from "@/lib/i18n/public-pages";

type Lang = "es" | "en";

export function LocalizedHeader({ locale, page }: { locale: Lang; page: PageKey }) {
  const t = CHROME[locale];
  return (
    <header className="sm-public-header sticky top-0 z-40 border-b border-blue-400/10 bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4">
        <a href={PAGE_PATHS.home[locale]} className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/10">
            <Activity className="h-5 w-5 text-blue-400" aria-hidden="true" />
          </span>
          <span className="hidden text-[17px] font-extrabold tracking-tight sm:inline sm:text-xl">
            stream<span className="text-blue-400">monitor</span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          <LanguageSwitcher page={page} current={locale} label={t.languageLabel} />
          <a href="/auth" className="hidden sm:inline-flex">
            <Button variant="ghost" size="sm">
              {t.login}
            </Button>
          </a>
          <a href="/auth?tab=signup">
            <Button
              size="sm"
              className="rounded-xl bg-blue-500 px-4 font-semibold text-white hover:bg-blue-400"
            >
              {t.signup} <ArrowRight className="hidden h-3.5 w-3.5 sm:inline" />
            </Button>
          </a>
        </div>
      </div>
    </header>
  );
}

/** States plainly that payment is Pix in BRL and the dashboard is in Portuguese. */
export function PaymentNotice({ locale }: { locale: Lang }) {
  const t = CHROME[locale];
  return (
    <section aria-label={t.paymentNoticeTitle} className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-amber-300/25 bg-amber-300/[.06] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-bold text-amber-100">{t.paymentNoticeTitle}</p>
          <p className="mt-1 text-sm leading-6 text-slate-300">
            {t.paymentNotice} {t.panelLanguageNote}
          </p>
        </div>
        <a
          href={TELEGRAM_CHANNEL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-200/30 bg-amber-200/10 px-4 py-2.5 text-sm font-bold text-amber-50 hover:bg-amber-200/20"
        >
          <Send className="h-4 w-4" /> {t.paymentNoticeCta}
        </a>
      </div>
    </section>
  );
}

export function LocalizedFooter({ locale }: { locale: Lang }) {
  const t = CHROME[locale];
  const p = PAGE_PATHS;
  return (
    <footer className="border-t border-white/10 bg-[#050C19] text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr] lg:gap-14 lg:py-16">
        <div className="space-y-4">
          <div className="flex items-center gap-3 text-white">
            <Activity className="h-7 w-7 text-blue-400" />
            <span className="text-xl font-extrabold tracking-tight">
              stream<span className="text-blue-400">monitor</span>
            </span>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-slate-400">{t.footerTagline}</p>
        </div>
        <div>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white">
            {t.footerPlatform}
          </h2>
          <nav aria-label={t.footerPlatform} className="grid gap-3 text-sm">
            <a href={p.iptv[locale]} className="w-fit hover:text-blue-400">
              {t.navIptv}
            </a>
            <a href={p.dns[locale]} className="w-fit hover:text-blue-400">
              {t.navDns}
            </a>
            <a href={p.apps[locale]} className="w-fit hover:text-blue-400">
              {t.navApps}
            </a>
            <a href={p.resellers[locale]} className="w-fit hover:text-blue-400">
              {t.navResellers}
            </a>
          </nav>
        </div>
        <div>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white">
            {t.footerLinks}
          </h2>
          <nav aria-label={t.footerLinks} className="grid gap-3 text-sm">
            <a href="/auth" className="w-fit hover:text-blue-400">
              {t.login}
            </a>
            <a
              href={TELEGRAM_CHANNEL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit hover:text-blue-400"
            >
              {t.footerTelegram}
            </a>
            <a href="/" hrefLang="pt-BR" lang="pt-BR" className="w-fit hover:text-blue-400">
              Português
            </a>
          </nav>
        </div>
      </div>
      <div className="border-t border-white/10 px-6 py-5 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Stream Monitor. {t.footerRights}
      </div>
    </footer>
  );
}

export function LocalizedLayout({
  locale,
  page,
  children,
}: {
  locale: Lang;
  page: PageKey;
  children: ReactNode;
}) {
  return (
    <div className="sm-landing min-h-screen bg-background text-foreground">
      <LocalizedHeader locale={locale} page={page} />
      <main>{children}</main>
      <LocalizedFooter locale={locale} />
    </div>
  );
}
