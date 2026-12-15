import {PremiumVitrineGate} from "@/components/vitrine/premium-vitrine-gate";
import {VerifiedPurchasePixel} from "@/components/verified-purchase-pixel";
import {Outlet,redirect,isRedirect,useRouterState} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
export async function requireAccount({location}:{location:{pathname:string}}){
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

}
export function AuthenticatedOutlet(){
 const pathname=useRouterState({select:state=>state.location.pathname});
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
  if(checkout||catalogPreview||helpPreview||accountManagement||partnerPortal||pathname==="/app/whatsapp")return <><VerifiedPurchasePixel/><Outlet/></>;
  return <><VerifiedPurchasePixel/><PremiumVitrineGate><Outlet/></PremiumVitrineGate></>;
}

