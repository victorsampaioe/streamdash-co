import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import {useBackendSessionLifecycle} from "@/lib/backend/selected/root-session";
import { backendConfig } from "@/lib/backend/mode";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { installChunkRecovery } from "@/lib/chunk-recovery";
import { trackMetaPageView, isPrivatePath } from "@/lib/meta-pixel";
import { captureAttribution, clearAttribution } from "@/lib/ad-attribution";
import { trackPosthogPage } from "@/lib/posthog-analytics";
import {trackAcquisitionPage} from "@/lib/acquisition-page";
import { onConsentChange, readChoice } from "@/lib/consent";
import { AdvertisingConsentBanner } from "@/components/advertising-consent-banner";
const VideoExportDock = lazy(() => import("@/components/vitrine/video-export-dock").then(m => ({ default: m.VideoExportDock })));


function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A rota que você tentou acessar não existe.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Voltar para o início
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error: unknownError, reset }: ErrorComponentProps) {
  const error = unknownError instanceof Error ? unknownError : new Error("Não foi possível carregar a página");
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-2xl text-left">
        <h1 className="text-xl font-semibold">Não foi possível carregar a página</h1>
        <p className="mt-4 text-sm text-muted-foreground">Houve uma falha ao carregar esta página. Tente novamente ou entre em contato com o suporte.</p>
        {import.meta.env.DEV && (
          <pre className="mt-4 max-h-80 overflow-auto rounded-md border border-border bg-muted p-4 text-xs whitespace-pre-wrap">{error.stack ?? error.message}</pre>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <a href="/" className="rounded-md border border-input bg-background px-4 py-2 text-sm hover:bg-accent">
            Início
          </a>
        </div>
      </div>
    </div>
  );
}


export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "theme-color", content: "#0A0A0A" },
      { title: "Stream Monitor | Ativação de Aplicativos e Vitrines" },
      { name: "description", content: "Ativação de aplicativos, carteira de saldo e vitrines de banners para revendedores." },
      { property: "og:site_name", content: "Stream Monitor" },
      { property: "og:title", content: "Stream Monitor | Ativação de Aplicativos e Banners" },
      { property: "og:description", content: "Ative aplicativos, gerencie seu saldo e personalize artes para sua revenda." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://streammonitor.site" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Stream Monitor | Ativação de Aplicativos e Banners" },
      { name: "twitter:description", content: "Ative aplicativos, gerencie seu saldo e personalize artes para sua revenda." },
    ],
    links: [
      { rel: "manifest", href: "/manifest.json" },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      // Font stylesheet is loaded after hydration; application CSS stays critical.
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const htmlLang = /^\/es(\/|$)/.test(pathname) ? "es" : /^\/en(\/|$)/.test(pathname) ? "en" : "pt-BR";
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Stream Monitor",
      "url": "https://streammonitor.site",
      "logo": "https://streammonitor.site/favicon.ico",
      "description": "Plataforma de ativação de aplicativos e criação de artes para revendedores."
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "name": "Stream Monitor",
      "url": "https://streammonitor.site",
      "inLanguage": "pt-BR"
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "name": "Stream Monitor",
      "operatingSystem": "Web",
      "applicationCategory": "BusinessApplication",
      "description": "Ativação de aplicativos, carteira de saldo e vitrines de banners.",
      "url": "https://streammonitor.site"
    }
  ];

  return (
    <html lang={htmlLang}>
      <head>
        <HeadContent />
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("/sw.js").then(registration => {
          console.log("SW registered:", registration.scope);
          
          // Forçar atualização se houver um novo worker esperando
          registration.onupdatefound = () => {
            const newWorker = registration.installing;
            if (newWorker) {
              newWorker.onstatechange = () => {
                if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                  console.log("Novo Service Worker disponível. Invalidação de cache recomendada.");
                  // Opcional: toast ou reload automático
                }
              };
            }
          };
        }).catch(err => {
          console.log("SW registration failed: ", err);
        });
      });
    }
  }, []);

  useEffect(() => installChunkRecovery(), []);

  // Visual preview only: the public production hostname stays unchanged.
  useEffect(() => {
    const host = window.location.hostname;
    const preview = host === "staging.streammonitor.site" || host === "streammonitor-cloudflare-preview.pages.dev" || host.endsWith(".streammonitor-cloudflare-preview.pages.dev");
    document.documentElement.classList.toggle("sm-next-preview", preview);
    return () => document.documentElement.classList.remove("sm-next-preview");
  }, []);

  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Keep the dock mounted after the first authenticated/video route, so ongoing video jobs survive navigation.
  const [hasVisitedPanel, setHasVisitedPanel] = useState(false);
  const needsVideoDock = isPrivatePath(pathname) || pathname.startsWith("/vitrine") || pathname.startsWith("/dashboard");
  useEffect(() => { if (needsVideoDock) setHasVisitedPanel(true); }, [needsVideoDock]);
  useEffect(() => {
    // The mobile homepage uses system fonts. Do not request external fonts
    // until a route or viewport actually uses them; preserve other screens.
    const id = "sm-deferred-fonts";
    const wide = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      if (pathname === "/" && !wide.matches) return;
      if (document.getElementById(id)) return;
      const stylesheet = document.createElement("link");
      stylesheet.id = id;
      stylesheet.rel = "stylesheet";
      stylesheet.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=optional";
      document.head.appendChild(stylesheet);
    };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, [pathname]);
  useEffect(() => {
    const attribution = captureAttribution();
    if (backendConfig.mode !== "cloudflare" && attribution && !isPrivatePath(window.location.pathname)) {
      window.__lovableEvents?.track?.("project.ad_landing", {
        source: attribution.source,
        utm_campaign: attribution.utm_campaign ?? "",
        landing_path: window.location.pathname,
      });
    }
    return onConsentChange(() => {
      if (readChoice("advertising") === "denied") clearAttribution();
      else captureAttribution();
    });
  }, []);
  useEffect(() => {
    void trackMetaPageView(pathname);
  }, [pathname]);
  useEffect(() => {
    if (pathname === "/")
      void trackAcquisitionPage("landing");
    return onConsentChange(() => {
      if (pathname === "/")
        void trackAcquisitionPage("landing");
    });
  }, [pathname]);
  // Privacy-respecting PostHog tracking, independently controlled by the
  // existing analytics consent preference. The key is not yet configured.
  useEffect(() => {
    void trackPosthogPage(pathname);
    return onConsentChange(() => { void trackPosthogPage(window.location.pathname); });
  }, [pathname]);

  useBackendSessionLifecycle(router,queryClient);


  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <Outlet />
        <Toaster richColors position="top-right" />
        <AdvertisingConsentBanner />
        {(needsVideoDock || hasVisitedPanel) && <Suspense fallback={null}><VideoExportDock /></Suspense>}
      </ThemeProvider>
    </QueryClientProvider>
  );
}
