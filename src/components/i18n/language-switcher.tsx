import { Globe } from "lucide-react";
import { LOCALE_LABELS, PAGE_PATHS, type Locale, type PageKey } from "@/lib/i18n/public-pages";

const ORDER: Locale[] = ["pt", "es", "en"];

/** Compact PT · ES · EN switcher linking to the equivalent page in each language. */
export function LanguageSwitcher({
  page,
  current,
  label = "Idioma",
}: {
  page: PageKey;
  current: Locale;
  label?: string;
}) {
  return (
    <nav
      aria-label={label}
      className="flex items-center gap-1 rounded-xl border border-blue-400/15 bg-white/[.03] px-1.5 py-1"
    >
      <Globe className="mx-1 hidden h-3.5 w-3.5 text-blue-300 sm:block" aria-hidden="true" />
      {ORDER.map((locale) => {
        const active = locale === current;
        return (
          <a
            key={locale}
            href={PAGE_PATHS[page][locale]}
            hrefLang={LOCALE_LABELS[locale].htmlLang}
            lang={LOCALE_LABELS[locale].htmlLang}
            title={LOCALE_LABELS[locale].name}
            aria-current={active ? "page" : undefined}
            className={
              "rounded-lg px-2 py-1 text-[11px] font-bold tracking-wide transition-colors " +
              (active
                ? "bg-blue-500 text-white"
                : "text-slate-300 hover:bg-blue-500/15 hover:text-white")
            }
          >
            {LOCALE_LABELS[locale].short}
          </a>
        );
      })}
    </nav>
  );
}
