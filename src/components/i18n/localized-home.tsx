import { LocalizedLayout, PaymentNotice } from "@/components/i18n/localized-shell";
import { PAGE_PATHS } from "@/lib/i18n/public-pages";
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
    price: "R$ 17,90",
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


export function LocalizedHome({ locale }: { locale: "es" | "en" }) {
  const es = locale === "es";
  return <LocalizedLayout locale={locale} page="home">
    <section className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
      <h1 className="max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">{es ? "Activa aplicaciones y crea diseños para tu negocio" : "Activate apps and create designs for your business"}</h1>
      <p className="mt-5 max-w-2xl text-lg text-muted-foreground">{es ? "Activaciones, saldo y banners personalizados para revendedores." : "App activation, wallet and custom banners for resellers."}</p>
      <p className="mt-5 text-2xl font-bold text-primary">R$ 15,00 / {es ? "mes" : "month"}</p>
      <div className="mt-7 flex flex-wrap gap-3"><a className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground" href="/auth?tab=signup">{es ? "Crear cuenta" : "Create account"}</a><a className="rounded-xl border px-5 py-3 font-bold" href={PAGE_PATHS.apps[locale]}>{es ? "Ver aplicaciones" : "Explore apps"}</a></div>
    </section>
    <section className="mx-auto max-w-6xl px-5 pb-16"><h2 className="mb-5 text-2xl font-bold">{es ? "Aplicaciones" : "Applications"}</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{FEATURED_APPS.map(app=><a className="rounded-xl border bg-card p-4" key={app.name} href={PAGE_PATHS.apps[locale]}><img src={app.logo} alt="" className="mb-3 h-16 w-16 rounded-lg object-cover"/><strong className="block text-sm">{app.name}</strong><span className="text-primary">{app.price}</span></a>)}</div></section>
    <section className="mx-auto max-w-6xl px-5 pb-16"><h2 className="text-2xl font-bold">{es ? "Banners y diseños personalizados" : "Custom banners and designs"}</h2><p className="my-3 text-muted-foreground">{es ? "Crea diseños para películas, series, fútbol, baloncesto y UFC." : "Create designs for movies, series, football, basketball and UFC."}</p><a href="/vitrine-banner" className="font-bold text-primary">{es ? "Explorar banners" : "Explore banners"} →</a></section>
    <PaymentNotice locale={locale} />
  </LocalizedLayout>;
}
