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
 return <div className="sm-app-shell sm-blue-native-shell min-h-dvh flex flex-col bg-background text-foreground">
  <aside className="sm-blue-nav sm-command-sidebar border-b border-border p-4 lg:flex lg:flex-col"><div className="flex items-center justify-between gap-3"><Link to="/app" className="flex items-center gap-2 font-bold"><Activity className="text-primary"/><span>stream<span className="text-cyan-400">monitor</span><small className="block text-[9px] tracking-[.18em] text-sky-300">BLUE EDITION</small></span></Link><Button variant="outline" disabled={busy} onClick={()=>void logout()}><LogOut className="h-4 w-4 mr-1"/>Sair</Button></div>
  <nav className="flex flex-wrap gap-2 pt-4" aria-label="Navegação"><Link to="/app" className="flex gap-1 items-center rounded-md px-3 py-2 text-sm hover:bg-accent"><LayoutDashboard size={16}/>Dashboard</Link><Link to="/app/servers" className="flex gap-1 items-center rounded-md px-3 py-2 text-sm hover:bg-accent"><ServerIcon size={16}/>Servidores</Link><Link to="/app/subscription" className="flex gap-1 items-center rounded-md px-3 py-2 text-sm hover:bg-accent"><CreditCard size={16}/>Minha assinatura</Link><Link to="/app/ajuda" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Ajuda</Link><Link to="/app/central" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Central Inteligente</Link><Link to="/app/radar-bloqueios" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Radar DNS</Link><Link to="/app/falhas" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Histórico DNS</Link><Link to="/app/tvplus-express" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>TV+ Express</Link><Link to="/app/ativacao-aplicativos" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Ativações</Link><Link to="/app/evidencias" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Evidências</Link><Link to="/app/alerts" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Alertas</Link>{session.data?.roles.some(r=>["admin","reseller","sub_reseller"].includes(r))&&<Link to="/app/reseller" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Revenda</Link>}{session.data?.roles.includes("admin")&&<><Link to="/app/admin" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Administração</Link><Link to="/app/admin/observabilidade" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Observabilidade</Link><Link to="/app/admin/ativacoes" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Gerir ativações</Link><Link to="/app/admin/core-logs" className="sm-command-nav-item rounded-md px-3 py-2 text-sm hover:bg-accent" activeProps={{"aria-current":"page"}}>Auditoria Core</Link></>}</nav>{error&&<p role="alert">{error}</p>}</aside>
  <main id="main-content" className="sm-blue-body mx-auto w-full max-w-[1720px] p-4 sm:p-8"><Outlet/></main>
 </div>;
}
