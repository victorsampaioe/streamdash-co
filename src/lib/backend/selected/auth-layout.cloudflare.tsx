import {Outlet,redirect,useRouterState} from "@tanstack/react-router";
import type {User} from "@supabase/supabase-js";
import {backendConfig} from "@/lib/backend/mode";
import {fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
export async function requireAccount({location}:{location:{pathname:string}}){
 if(backendConfig.mode!=="cloudflare"||!backendConfig.apiBase)throw Error("Backend unavailable");
 // A network failure is not a logged-out session.
 const session=await fetchCloudflareSession(backendConfig.apiBase);
 if(!session)throw redirect({to:"/auth",search:{redirect:location.pathname.startsWith("/app")?location.pathname:"/app"}});
 return {user:{id:session.user.id,email:session.user.email??undefined} as User};
}
export function AuthenticatedOutlet(){
 const pathname=useRouterState({select:state=>state.location.pathname}).replace(/\/$/,"");
 if(["/app","/app/servers","/app/subscription","/app/ajuda","/app/admin","/app/admin/telegram-guard","/app/alerts","/app/reseller","/app/falhas","/app/central","/app/admin/observabilidade","/app/admin/core-logs","/app/evidencias","/app/ativacao-aplicativos","/app/admin/ativacoes","/app/tvplus-express","/app/radar-bloqueios","/app/sorteios","/app/admin/radar-bloqueios"].includes(pathname)||/^\/app\/servers\/[0-9a-f-]{36}$/i.test(pathname))return <Outlet/>;
 return <main className="mx-auto max-w-xl p-6"><h1 className="text-xl font-bold">Ferramenta ainda em migração</h1><p className="mt-2 text-muted-foreground">Esta função ainda não está disponível na Cloudflare.</p><a href="/app" className="mt-4 inline-block text-primary">Voltar ao painel</a></main>;
}
