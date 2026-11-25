import {Link,Outlet,useNavigate} from "@tanstack/react-router";
import {useQueryClient,useQuery} from "@tanstack/react-query";
import {Activity,LayoutDashboard,ServerIcon,CreditCard,LogOut} from "lucide-react";
import {useState} from "react";
import {Button} from "@/components/ui/button";
import {cloudflareLogout,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
import {backendConfig} from "@/lib/backend/mode";
import {clearVideoJobOnSignOut} from "@/lib/vitrine-video-background-job";
export default function AppOutletShell(){
 const qc=useQueryClient(),navigate=useNavigate();
 const session=useQuery({queryKey:["cloudflare-layout-session"],queryFn:()=>{if(!backendConfig.apiBase)throw Error("Backend unavailable");return fetchCloudflareSession(backendConfig.apiBase)},staleTime:20000,retry:false});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function logout(){
   if(!backendConfig.apiBase||busy)return;
   setBusy(true);setError("");
   try{await cloudflareLogout(backendConfig.apiBase);clearVideoJobOnSignOut();qc.clear();await navigate({to:"/auth",replace:true});}
   catch{setError("Não foi possível encerrar a sessão. Tente novamente.");}
   finally{setBusy(false);}
 }
 return <div className="sm-app-shell min-h-dvh flex flex-col bg-background text-foreground">
  <header className="border-b border-border p-4"><div className="flex items-center justify-between gap-3"><Link to="/app" className="flex items-center gap-2 font-bold"><Activity className="text-primary"/>Stream Monitor</Link><Button variant="outline" disabled={busy} onClick={()=>void logout()}><LogOut className="h-4 w-4 mr-1"/>Sair</Button></div>
  <nav className="flex flex-wrap gap-2 pt-4" aria-label="Navegação"><Link to="/app" className="flex gap-1 items-center rounded-md px-3 py-2 text-sm hover:bg-accent"><LayoutDashboard size={16}/>Dashboard</Link><Link to="/app/servers" className="flex gap-1 items-center rounded-md px-3 py-2 text-sm hover:bg-accent"><ServerIcon size={16}/>Servidores</Link><Link to="/app/subscription" className="flex gap-1 items-center rounded-md px-3 py-2 text-sm hover:bg-accent"><CreditCard size={16}/>Minha assinatura</Link><Link to="/app/ajuda" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Ajuda</Link><Link to="/app/central" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Central Inteligente</Link><Link to="/app/radar-bloqueios" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Radar DNS</Link><Link to="/app/falhas" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Histórico DNS</Link><Link to="/app/tvplus-express" className="rounded-md px-3 py-2 text-sm hover:bg-accent">TV+ Express</Link><Link to="/app/ativacao-aplicativos" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Ativações</Link><Link to="/app/evidencias" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Evidências</Link><Link to="/app/alerts" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Alertas</Link>{session.data?.roles.some(r=>["admin","reseller","sub_reseller"].includes(r))&&<Link to="/app/reseller" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Revenda</Link>}{session.data?.roles.includes("admin")&&<><Link to="/app/admin" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Administração</Link><Link to="/app/admin/observabilidade" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Observabilidade</Link><Link to="/app/admin/ativacoes" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Gerir ativações</Link><Link to="/app/admin/core-logs" className="rounded-md px-3 py-2 text-sm hover:bg-accent">Auditoria Core</Link></>}</nav>{error&&<p role="alert">{error}</p>}</header>
  <main id="main-content" className="mx-auto w-full max-w-[1720px] p-4 sm:p-8"><Outlet/></main>
 </div>;
}
