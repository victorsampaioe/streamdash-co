import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocalizedLayout, PaymentNotice } from "@/components/i18n/localized-shell";
import { CHROME, INFO_PAGES, PAGE_PATHS, type PageKey } from "@/lib/i18n/public-pages";

type InfoKey = Exclude<PageKey, "home">;

export function LocalizedInfoPage({ page, locale }: { page: InfoKey; locale: "es" | "en" }) {
  const t = INFO_PAGES[page][locale];
  return (
    <LocalizedLayout locale={locale} page={page}>
      <div className="mx-auto max-w-4xl px-4 py-14 sm:py-16">
        <a
          href={PAGE_PATHS.home[locale]}
          className="mb-8 inline-block text-primary hover:underline"
        >
          {CHROME[locale].back}
        </a>
        <h1 className="mb-6 text-3xl font-bold sm:text-4xl md:text-5xl">{t.heading}</h1>
        <p className="mb-12 text-lg text-muted-foreground sm:text-xl">{t.intro}</p>

        <div className="mb-14 grid gap-6 md:grid-cols-2">
          {t.blocks.map((block) => (
            <section
              key={block.title}
              className="space-y-3 rounded-2xl border border-border/60 bg-card/40 p-6"
            >
              <h2 className="text-xl font-bold sm:text-2xl">{block.title}</h2>
              {block.text && (
                <p className="text-sm leading-relaxed text-muted-foreground">{block.text}</p>
              )}
              {block.items && (
                <ul className="space-y-2 text-muted-foreground">
                  {block.items.map((item) => (
                    <li key={item} className="flex gap-2 text-sm">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />{" "}
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {t.highlights && (
          <section className="mb-14 rounded-2xl border border-primary/20 bg-primary/10 p-8 text-center">
            <h2 className="mb-6 text-2xl font-bold sm:text-3xl">{t.highlightsTitle}</h2>
            <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
              {t.highlights.map((item) => (
                <div key={item} className="font-semibold">
                  {item}
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mb-6 rounded-2xl border border-border/60 bg-card/50 p-8 text-center">
          <h2 className="mb-4 text-2xl font-bold">{t.ctaTitle}</h2>
          <a href={t.ctaHref}>
            <Button size="lg" className="glow-primary">
              {t.ctaButton}
            </Button>
          </a>
        </div>
      </div>
      <PaymentNotice locale={locale} />
    </LocalizedLayout>
  );
}
