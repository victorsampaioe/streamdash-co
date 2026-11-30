import {Link,Outlet,useNavigate,useRouterState} from "@tanstack/react-router";
import {Activity,LayoutDashboard,ServerIcon,Bell,Users,LogOut,Sun,Moon,Menu,Send,Sparkles,BookOpen,Globe,ShoppingBag,Gauge,Smartphone,Wallet,KeyRound,Film,ChevronDown,ChevronRight,Settings2,ShieldAlert,Trophy,CreditCard,Radio,Gift,Lock} from "lucide-react";
import {useEffect,useState,useSyncExternalStore} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Sheet,SheetContent,SheetTrigger,SheetTitle,SheetHeader} from "@/components/ui/sheet";
import {useTheme} from "@/components/theme-provider";
import {cn} from "@/lib/utils";
import {cloudflareLogout,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
import {backendConfig} from "@/lib/backend/mode";
import {clearVideoJobOnSignOut} from "@/lib/vitrine-video-background-job";
function useSession(){return useQuery({queryKey:["cloudflare-layout-session"],queryFn:()=>{if(!backendConfig.apiBase)throw Error("Backend unavailable");return fetchCloudflareSession(backendConfig.apiBase)},staleTime:20000,retry:false});}
const desktopQuery = "(min-width: 1024px)";
function subscribeDesktop(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function desktopSnapshot() {
  return typeof window !== "undefined" && !!window.matchMedia &&
    window.matchMedia(desktopQuery).matches;
}


const available=new Set(["/app","/app/servers","/app/subscription","/app/ajuda","/app/admin","/app/admin/telegram-guard","/app/alerts","/app/reseller","/app/falhas","/app/central","/app/admin/observabilidade","/app/admin/core-logs","/app/evidencias","/app/ativacao-aplicativos","/app/admin/ativacoes","/app/tvplus-express","/app/radar-bloqueios","/admin/designer-lab"]);
function useNavItems(){
 const session=useSession().data,roles=session?.roles??[],admin=roles.includes("admin"),reseller=admin||roles.some(r=>r==="reseller"||r==="sub_reseller");
 const items=[
 {to:"/app",label:"Dashboard",icon:LayoutDashboard},
 {to:"/app/servers",label:"Servidores",icon:ServerIcon},
 {to:"/app/falhas",label:"Radar de Falhas",icon:Gauge},
 {to:"/app/radar-bloqueios",label:"Radar Inteligente DNS",icon:ShieldAlert},
 {to:"/app/alerts",label:"Alertas",icon:Bell},
 {to:"/app/diagnostico",label:"Diagnóstico",icon:Activity},
 {to:"/app/ranking",label:"Ranking",icon:Trophy},
 {to:"/app/performance",label:"Performance",icon:Gauge},
 {to:"/aplicativos",label:"Status dos Aplicativos",icon:Smartphone},
 {to:"/app/ativacao-aplicativos",label:"Ativação de Aplicativos",icon:Smartphone},
 {to:"/app/tvplus-express",label:"TV+ Express · Códigos",icon:KeyRound},
 {to:"/app/ativacao-anual",label:"Ativação Anual · Novidade",icon:KeyRound},
 {to:"/app/central",label:"Central Inteligente",icon:ShieldAlert},
 {to:"/app/radar",label:"Radar Brasil",icon:Radio},
 {to:"/app/inteligencia",label:"Inteligência de Conteúdo",icon:Sparkles},
 {to:"/app/conteudo-servidor",label:"Conteúdo do Servidor",icon:Film},
 {to:"/vitrine-futebol",label:"Vitrine IA Futebol",icon:Trophy},
 {to:"/vitrine-basquete",label:"Vitrine Basquete",icon:Trophy},
 {to:"/vitrine-ufc",label:"Vitrine UFC",icon:Trophy},
 {to:"/vitrine-banner",label:"Vitrine Banner · ilimitada",icon:Sparkles},
 {to:"/vitrine-ai",label:"Vitrine IA · 5 por dia",icon:Sparkles},
 {to:"/vitrine-video-modelos",label:"Vitrine Vídeos · Minha Marca",icon:Sparkles},
 {to:"/app/indique",label:"Indique e Ganhe · 30%",icon:Gift},
 {to:"/app/achievements",label:"Conquistas",icon:Trophy},
 {to:"/app/subscription",label:"Minha Assinatura",icon:CreditCard},
 {to:"/app/ajuda",label:"Central de Ajuda",icon:BookOpen},
 {to:"/app/configuracoes#identidade-visual",label:"Identidade visual · Logo padrão",icon:Settings2},
 ...(reseller?[{to:"/app/reseller",label:"Painel Revendedor",icon:ShoppingBag},{to:"/app/pagina",label:"Minha Página",icon:Globe},{to:"/app/central-clientes",label:"Ajuda para Clientes",icon:BookOpen},{to:"/app/evidencias",label:"Biblioteca de Evidências",icon:BookOpen}]:[]),
 ...(admin?[{to:"/app/admin",label:"Admin · Central de controle",icon:Users},{to:"/app/admin/telegram-guard",label:"Admin · Entregas Telegram",icon:Bell},{to:"/app/admin/observabilidade",label:"Admin · Central de Inteligência",icon:Gauge},{to:"/app/admin/ativacoes",label:"Admin · Preços de Ativação",icon:Wallet},{to:"/app/admin/core-logs",label:"Admin · Auditoria Core",icon:ShieldAlert},{to:"/app/admin/aplicativos-parceiros",label:"Admin · Parceiros de Apps",icon:Smartphone},{to:"/app/admin/radar-bloqueios",label:"Admin · Inteligência DNS",icon:ShieldAlert},{to:"/app/auditoria",label:"Auditoria Visual",icon:ShieldAlert}]:[]),
 ...(admin&&session?.user.email?.toLowerCase()==="victorsampaio133@gmail.com"?[{to:"/admin/designer-lab",label:"Designer IA Pro · Beta",icon:Sparkles}]:[])
 ];return items;
}
const NAV_GROUPS = [
 {name:"Visão geral", labels:["Dashboard"]},
 {name:"Servidores e monitoramento",labels:["Servidores","Radar de Falhas","Radar Inteligente DNS","Alertas","Diagnóstico","Ranking","Performance","Status dos Aplicativos","Biblioteca de Evidências","Evidências"]},
 {name:"Ativação de Aplicativos",labels:["Ativação de Aplicativos","TV+ Express"]},
 {name:"Ativação Anual",labels:["Ativação Anual"]},
 {name:"Inteligência e conteúdo",labels:["Central Inteligente","Radar Brasil","Inteligência de Conteúdo","Conteúdo do Servidor"]},
 {name:"Vitrine e artes",labels:["Designer IA Pro","Vitrine IA Futebol","Vitrine Basquete","Vitrine UFC","Vitrine Banner","Vitrine IA","Vitrine Vídeos","Admin · Vitrine Vídeo MP4","Admin · Biblioteca de Vídeos"]},
 {name:"Revenda",labels:["Painel Revendedor","Minha Página","Indique e Ganhe","Conquistas","Portal de Parceiros","Portal do Aplicativo"]},
 {name:"Assinatura e créditos",labels:["Minha Assinatura"]},
 {name:"Ajuda e suporte",labels:["Central de Ajuda","Ajuda para Clientes"]},
 {name:"Configurações",labels:["Identidade visual"]},
 {name:"Administração",labels:["Admin ·","Auditoria Visual"]},
] as const;

function NavList({onNavigate}:{onNavigate?:()=>void}){
 const pathname=useRouterState({select:r=>r.location.pathname}).replace(/\/$/,"");
 const items=useNavItems();
 const groups=NAV_GROUPS.map(g=>({...g,items:items.filter(i=>g.labels.some(l=>i.label===l||i.label.startsWith(l+" ·")||i.label.startsWith(l+" "))) }));
 const activeGroup=groups.find(g=>g.items.some(i=>i.to==="/app"?pathname==="/app":pathname===i.to||pathname.startsWith(i.to+"/")))?.name??"Visão geral";
 const [open,setOpen]=useState<string[]>([activeGroup]);
 useEffect(()=>{setOpen(prev=>prev.includes(activeGroup)?prev:[...prev,activeGroup]);},[activeGroup]);
 return <nav className="sm-command-nav px-3 py-5 space-y-2 flex-1" aria-label="Navegação principal">{groups.filter(g=>g.items.length).map(g=><div key={g.name} className="rounded-lg"><button type="button" aria-expanded={open.includes(g.name)} onClick={()=>setOpen(v=>v.includes(g.name)?v.filter(x=>x!==g.name):[...v,g.name])} className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-bold text-sidebar-foreground/75 hover:bg-sidebar-accent/60"><span>{g.name}</span>{open.includes(g.name)?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</button>{open.includes(g.name)&&<div className="space-y-0.5 pl-1">{g.items.map(i=>{const active=i.to==="/app"?pathname==="/app":pathname===i.to||pathname.startsWith(i.to+"/");const cls=cn("sm-command-nav-item group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors",active?"bg-primary/15 text-primary font-semibold":"text-sidebar-foreground/65 hover:bg-sidebar-accent/65");return !available.has(i.to)?<span key={i.to} className={cls+" opacity-50"} title="Em migração" aria-disabled="true"><i.icon className="h-4 w-4 shrink-0"/><span className="flex-1">{i.label}</span><Lock size={12}/></span>:i.to==="/admin/designer-lab"?<a key={i.to} href={i.to} className={cls}><i.icon className="h-4 w-4"/>{i.label}</a>:<Link key={i.to} to={i.to} className={cls} aria-current={active?"page":undefined} onClick={onNavigate}><i.icon className="h-4 w-4 shrink-0"/><span>{i.label}</span></Link>})}</div>}</div>)}</nav>;
}
function Sidebar() {
  return (
    <aside className="sm-command-sidebar hidden lg:flex w-[272px] xl:w-[290px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="p-6 flex items-center gap-3 border-b border-sidebar-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 ring-1 ring-primary/30"><Activity className="h-5 w-5 text-primary" /></div>
        <div className="leading-tight"><div className="font-extrabold tracking-tight">stream<span className="text-primary">monitor</span></div><div className="text-[10px] uppercase tracking-[.2em] text-sky-300/80">BLUE EDITION</div></div>
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <NavList />
      </div>
      <div className="p-4 border-t border-sidebar-border mt-auto space-y-2">
        <TelegramLink />
        <SignOutButton />
      </div>
    </aside>
  );
}

function TelegramLink() {
  return (
    <a
      href="https://t.me/+RId642Ac4AFkOWFh"
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent/50 transition-colors"
    >
      <Send className="h-4 w-4" /> Novidades no Telegram
    </a>
  );
}

function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden h-10 w-10 rounded-xl border border-sky-400/20 bg-sky-400/[0.06] text-sky-100 hover:bg-sky-400/15" aria-label="Abrir menu">
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-0 bg-sidebar text-sidebar-foreground flex flex-col h-full overflow-hidden">
        <SheetHeader className="p-5 border-b border-sidebar-border">
          <SheetTitle className="flex items-center gap-2 text-left">
            <Activity className="h-5 w-5 text-primary" />
            <span className="font-bold tracking-tight">stream<span className="text-primary">monitor</span></span>
          </SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          <NavList onNavigate={() => setOpen(false)} />
        </div>
        <div className="p-3 border-t border-sidebar-border mt-auto space-y-1">
          <TelegramLink />
          <SignOutButton />
        </div>
      </SheetContent>
    </Sheet>
  );
}


function Topbar(){
 const {theme,toggle}=useTheme();const admin=useSession().data?.roles.includes("admin");
 return <header className={["sm-command-topbar sticky top-0 z-30 flex min-h-[72px] items-center gap-2 border-b px-4 backdrop-blur-xl lg:px-8",theme==="dark"?"border-sky-400/15 bg-[#071326]/95 text-slate-100":"border-border/60 bg-background/95"].join(" ")}><MobileNav/><div className="flex min-w-0 items-center gap-2 lg:hidden"><Activity className="h-6 w-6 shrink-0 text-sky-400"/><span className="truncate text-sm font-extrabold">Stream <span className="text-sky-400">Monitor</span></span></div><div className="hidden lg:flex flex-1 items-center gap-2 text-xs font-medium text-muted-foreground"><span className="h-2 w-2 rounded-full bg-primary"/>Centro de operações / Stream Monitor</div><div className="flex-1 lg:hidden"/>{admin&&<Link to="/app/admin" aria-label="Abrir painel administrativo"><Button size="sm" variant="outline" className="h-10 rounded-xl"><ShieldAlert className="h-4 w-4"/><span className="hidden sm:inline">Admin</span></Button></Link>}<Button variant="ghost" size="icon" onClick={toggle} aria-label="Alternar tema" className="h-10 w-10 rounded-xl border border-sky-400/15">{theme==="dark"?<Sun size={16}/>:<Moon size={16}/>}</Button></header>;
}
function SignOutButton(){
 const qc=useQueryClient(),navigate=useNavigate();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function signOut(){if(!backendConfig.apiBase||busy)return;setBusy(true);setError("");try{await cloudflareLogout(backendConfig.apiBase);clearVideoJobOnSignOut();await qc.cancelQueries();qc.clear();await navigate({to:"/auth",replace:true});}catch{setError("Não foi possível encerrar a sessão.");}finally{setBusy(false);}}
 return <><Button variant="ghost" className="w-full justify-start" disabled={busy} onClick={()=>void signOut()}><LogOut className="h-4 w-4 mr-2"/>Sair</Button>{error&&<p role="alert" className="text-xs">{error}</p>}</>;
}
export default function AppOutletShell(){
 const desktop=useSyncExternalStore(subscribeDesktop,desktopSnapshot,()=>false);
 return <div className="sm-app-shell min-h-dvh flex min-w-0 bg-background text-foreground">{desktop&&<Sidebar/>}<div className="sm-app-body flex-1 flex flex-col min-w-0"><Topbar/><main id="main-content" className="sm-command-content flex-1 min-w-0 px-4 py-5 sm:px-6 sm:py-7 xl:px-10 xl:py-9 max-w-[1720px] w-full mx-auto"><Outlet/></main></div></div>;
}
