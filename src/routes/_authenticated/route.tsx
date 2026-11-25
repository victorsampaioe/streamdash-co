import {PremiumVitrineGate} from "@/components/vitrine/premium-vitrine-gate";
import {VerifiedPurchasePixel} from "@/components/verified-purchase-pixel";
import { createFileRoute, Outlet, redirect, isRedirect, useRouter, useRouterState, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { backendConfig } from "@/lib/backend/mode";
import { fetchCloudflareSession } from "@/lib/backend/cloudflare-client";
import { isChunkLoadError, recoverFromChunkError } from "@/lib/chunk-recovery";


export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({location}) => {
    // Cloudflare mode is opt-in (VITE_BACKEND_MODE); legacy stays the default and rollback.
    if (backendConfig.mode === "cloudflare" && backendConfig.apiBase) {
      const session = await fetchCloudflareSession(backendConfig.apiBase).catch(() => null);
      // Only id/email exist in Cloudflare mode; pages still reading other User fields
      // are listed as pending in docs/migration-cloudflare/INVENTARIO-RUNTIME-2026-11-24.md.
      if (session) return { user: { id: session.user.id, email: session.user.email ?? undefined } as unknown as User };
      throw redirect({ to: "/auth", search: { redirect: location.pathname.startsWith("/app") ? location.pathname : "/app" } });
    }
    try {
      // A locally cached, unexpired session makes SPA navigation immediate.
      // Sensitive operations remain verified by server functions and RLS.
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (session?.user && session.expires_at && session.expires_at * 1000 > Date.now() + 60_000)
        return { user: session.user };

      // Revalidate or refresh when no safely unexpired session is available.
      const { data, error } = await supabase.auth.getUser();
      if (!error && data.user) return { user: data.user };

      throw redirect({ to: "/auth", search: { redirect: location.pathname.startsWith("/app") ? location.pathname : "/app" } });
    } catch (err) {
      if (isRedirect(err)) throw err;
      // Never bubble transient auth/network failures to the root error boundary.
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }) as never);
      if (sessionData?.session?.user) return { user: sessionData.session.user };
      throw redirect({ to: "/auth", search: { redirect: location.pathname.startsWith("/app") ? location.pathname : "/app" } });
    }
  },
  component: AuthenticatedOutlet,
  errorComponent: AuthedError,
});

/** Only subscription purchase/management remains available without a paid plan. */
function AuthenticatedOutlet(){
  const pathname=useRouterState({select:state=>state.location.pathname});
  if (backendConfig.mode === "cloudflare") {
    // Only these existing screens have a native read model. Do not mount
    // legacy premium actions with a Cloudflare session or treat an incomplete
    // entitlement snapshot as authority for writes.
    const path=pathname.replace(/\/$/,"");
    if (path==="/app"||path==="/app/servers"||path==="/app/subscription")return <Outlet/>;
    return <main className="mx-auto max-w-xl p-6"><h1 className="text-xl font-bold">Ferramenta ainda em migração</h1><p className="mt-2 text-muted-foreground">Esta função ainda não está disponível no ambiente Cloudflare.</p><a href="/app" className="mt-4 inline-block text-primary">Voltar ao painel</a></main>;
  }
  const checkout=pathname==="/app/subscription"||pathname.startsWith("/app/subscription/");
  // Unpaid customers can browse real public app prices and help articles.
  // Payment creation / license activation is authorized separately by the
  // checkout Worker, NOT by this frontend route exception.
  const catalogPreview=pathname==="/app/ativacao-aplicativos";
  const helpPreview=pathname==="/app/ajuda";
  // Account management and reseller top-up must remain available to restore access.
  const accountManagement=pathname==="/app/settings"||pathname.startsWith("/app/settings/")
    ||pathname==="/app/reseller"||pathname.startsWith("/app/reseller/");
  const partnerPortal=pathname==="/app/parceiro-aplicativo"||pathname.startsWith("/app/parceiro-aplicativo/");
  // Application owners receive an independent commission portal; it is not a paid Vitrine feature.
  // The portal server function validates membership on every private data request.
  if(checkout||catalogPreview||helpPreview||accountManagement||partnerPortal)return <><VerifiedPurchasePixel/><Outlet/></>;
  return <><VerifiedPurchasePixel/><PremiumVitrineGate><Outlet/></PremiumVitrineGate></>;
}

function AuthedError({ error: unknownError, reset }: ErrorComponentProps) {
  const error = unknownError instanceof Error ? unknownError : new Error("Não foi possível carregar o painel");
  const router = useRouter();
  const chunk = isChunkLoadError(error);

  useEffect(() => {
    console.error(error);
    // Slow/unstable mobile connections often drop a lazily-loaded script.
    // Recover automatically instead of showing a dead end.
    if (chunk) recoverFromChunkError();
  }, [error, chunk]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">
          {chunk ? "Recarregando o painel..." : "Não foi possível carregar o painel"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {chunk
            ? "A conexão caiu durante o carregamento. Estamos tentando de novo."
            : "Verifique sua conexão e tente novamente."}
        </p>
        {import.meta.env.DEV && <p className="mt-2 break-words text-xs font-mono text-muted-foreground/70 text-left max-h-48 overflow-auto bg-muted/50 p-2 rounded">{error?.stack || error?.message}</p>}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <a href="/auth" className="rounded-md border border-input bg-background px-4 py-2 text-sm hover:bg-accent">
            Entrar de novo
          </a>
        </div>
      </div>
    </div>
  );
}
