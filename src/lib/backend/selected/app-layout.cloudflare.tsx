import {Link,Outlet,useNavigate,useRouterState} from "@tanstack/react-router";
import {Activity,LayoutDashboard,ServerIcon,Bell,Users,LogOut,Sun,Moon,Menu,Send,Sparkles,BookOpen,Globe,ShoppingBag,Gauge,Smartphone,Wallet,KeyRound,Film,ChevronDown,ChevronRight,Settings2,ShieldAlert,Trophy,CreditCard,Radio,Gift,Lock,Search,Home,Grid2X2,ArrowUpRight} from "lucide-react";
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
 {name:"Início", labels:["Dashboard"]},
 {name:"Monitoramento",labels:["Servidores","Radar de Falhas","Radar Inteligente DNS","Alertas","Diagnóstico","Ranking","Performance","Status dos Aplicativos","Biblioteca de Evidências","Evidências"]},
 {name:"Ativações",labels:["Ativação de Aplicativos","TV+ Express","Ativação Anual"]},
 {name:"Inteligência e conteúdo",labels:["Central Inteligente","Radar Brasil","Inteligência de Conteúdo","Conteúdo do Servidor"]},
 {name:"Vitrine e artes",labels:["Designer IA Pro","Vitrine IA Futebol","Vitrine Basquete","Vitrine UFC","Vitrine Banner","Vitrine IA","Vitrine Vídeos","Admin · Vitrine Vídeo MP4","Admin · Biblioteca de Vídeos"]},
 {name:"Revenda",labels:["Painel Revendedor","Minha Página","Indique e Ganhe","Conquistas","Portal de Parceiros","Portal do Aplicativo"]},
 {name:"Financeiro",labels:["Minha Assinatura"]},
 {name:"Ajuda e suporte",labels:["Central de Ajuda","Ajuda para Clientes"]},
 {name:"Configurações",labels:["Identidade visual"]},
 {name:"Administração",labels:["Admin ·","Auditoria Visual"]},
] as const;

const sectionIcons=[Home,ServerIcon,Smartphone,Sparkles,Film,ShoppingBag,Wallet,BookOpen,Settings2,ShieldAlert];
function NavList({onNavigate}:{onNavigate?:()=>void}){
 const pathname=useRouterState({select:r=>r.location.pathname}).replace(/\/$/,"");
 const items=useNavItems();
 const [search,setSearch]=useState("");
 const normalized=search.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const groups=NAV_GROUPS.map((g,n)=>({...g,icon:sectionIcons[n]??Grid2X2,items:items.filter(i=>g.labels.some(l=>i.label===l||i.label.startsWith(l+" ·")||i.label.startsWith(l+" "))).filter(i=>!normalized||(g.name+" "+i.label).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().includes(normalized))}));
 const activeGroup=groups.find(g=>g.items.some(i=>i.to==="/app"?pathname==="/app":pathname===i.to||pathname.startsWith(i.to+"/")))?.name??"Início";
 const [open,setOpen]=useState<string[]>([activeGroup]);
 useEffect(()=>{setOpen(prev=>prev.includes(activeGroup)?prev:[...prev,activeGroup]);},[activeGroup]);
 return <nav className="px-3 py-4 space-y-1.5" aria-label="Navegação principal">
 <div className="relative mb-4"><Search size={16} className="absolute left-3 top-3 text-muted-foreground"/><input aria-label="Buscar ferramenta" placeholder="Buscar ferramenta..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full h-10 rounded-xl border border-border bg-background/60 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"/></div>
 <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[.18em] text-muted-foreground">Seu espaço de trabalho</p>
 {groups.filter(g=>g.items.length).map(g=><div key={g.name}>{g.name==="Início"&&!normalized?<Link to="/app" onClick={onNavigate} aria-current={pathname==="/app"?"page":undefined} className={cn("flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold",pathname==="/app"?"bg-primary/15 text-primary":"text-foreground/80 hover:bg-muted")}><Home size={18}/>Início</Link>:<><button type="button" aria-expanded={!!normalized||open.includes(g.name)} onClick={()=>setOpen(v=>v.includes(g.name)?v.filter(x=>x!==g.name):[...v,g.name])} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-foreground/80 hover:bg-muted"><g.icon size={18} className="shrink-0 text-sky-500"/><span className="flex-1">{g.name}</span>{normalized||open.includes(g.name)?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button>{(normalized||open.includes(g.name))&&<div className="ml-5 space-y-1 border-l border-border pl-2">{g.items.map(i=>{const active=i.to==="/app"?pathname==="/app":pathname===i.to||pathname.startsWith(i.to+"/");const cls=cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-[13px] leading-snug",active?"bg-primary/15 text-primary font-semibold":"text-muted-foreground hover:bg-muted hover:text-foreground");return !available.has(i.to)?<span key={i.to} className={cls+" opacity-60"} aria-disabled="true" title="Em migração"><i.icon size={15} className="shrink-0"/><span className="flex-1">{i.label}</span><Lock size={12} className="shrink-0"/></span>:i.to==="/admin/designer-lab"?<a key={i.to} href={i.to} className={cls}><i.icon size={15}/>{i.label}</a>:<Link key={i.to} to={i.to} className={cls} aria-current={active?"page":undefined} onClick={onNavigate}><i.icon size={15} className="shrink-0"/><span>{i.label}</span></Link>})}</div>}</>}</div>)}
 {normalized&&!groups.some(g=>g.items.length)&&<p className="px-3 py-4 text-xs text-muted-foreground">Nenhuma ferramenta encontrada.</p>}
 </nav>;
}
function Brand(){return <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-gradient-to-br from-sky-400 to-blue-700 text-white shadow-lg shadow-blue-500/20"><Activity size={23}/></span><div className="leading-tight"><div className="text-[17px] font-extrabold tracking-tight">stream<span className="text-sky-500">monitor</span></div><div className="text-[9px] font-bold uppercase tracking-[.2em] text-muted-foreground">Workspace</div></div></div>}
function Sidebar(){return <aside className="sticky top-0 hidden h-dvh w-[262px] shrink-0 flex-col border-r border-border bg-card lg:flex xl:w-[278px]"><div className="px-5 py-6"><Brand/></div><div className="min-h-0 flex-1 overflow-y-auto"><NavList/></div><div className="border-t border-border p-3"><TelegramLink/><SignOutButton/></div></aside>}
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

function MobileNav({bottom=false}:{bottom?:boolean}){
 const [open,setOpen]=useState(false);
 return <Sheet open={open} onOpenChange={setOpen}><SheetTrigger asChild>{bottom?<button type="button" className="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium text-muted-foreground" aria-label="Todas as ferramentas"><Grid2X2 size={21}/>Mais</button>:<Button variant="ghost" size="icon" className="lg:hidden rounded-xl" aria-label="Abrir menu"><Menu size={23}/></Button>}</SheetTrigger><SheetContent side="left" className="flex h-full w-[min(88vw,330px)] flex-col overflow-hidden border-border bg-card p-0 text-foreground"><SheetHeader className="border-b border-border p-5"><SheetTitle className="text-left"><Brand/></SheetTitle></SheetHeader><div className="min-h-0 flex-1 overflow-y-auto"><NavList onNavigate={()=>setOpen(false)}/></div><div className="border-t border-border p-3"><TelegramLink/><SignOutButton/></div></SheetContent></Sheet>;
}
function Topbar(){
 const {theme,toggle}=useTheme(),session=useSession().data;
 const pathname=useRouterState({select:r=>r.location.pathname}).replace(/\/$/,"");
 const items=useNavItems();
 const title=items.find(i=>i.to===pathname)?.label??"Seu painel";
 return <header className="sticky top-0 z-30 flex min-h-[66px] items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur-lg sm:px-6"><MobileNav/><div className="flex items-center gap-2 lg:hidden"><Activity size={23} className="text-sky-500"/><span className="text-sm font-extrabold">Stream<span className="text-sky-500">Monitor</span></span></div><div className="hidden lg:block"><p className="text-xs text-muted-foreground">Seu espaço / Stream Monitor</p><p className="text-sm font-semibold">{title}</p></div><div className="flex-1"/>{session?.roles.includes("admin")&&<Link to="/app/admin" aria-label="Administração" className="rounded-xl border border-border p-2.5 text-primary"><ShieldAlert size={18}/></Link>}<Link to="/app/alerts" aria-label="Alertas" className="rounded-xl border border-border p-2.5"><Bell size={18}/></Link><Button variant="ghost" size="icon" onClick={toggle} aria-label="Alternar tema" className="rounded-xl border border-border">{theme==="dark"?<Sun size={17}/>:<Moon size={17}/>}</Button><div className="hidden h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-sm font-bold uppercase text-primary sm:flex" title={session?.user.email??"Conta"}>{session?.user.email?.slice(0,1)??"S"}</div></header>
}
function BottomNav(){
 const pathname=useRouterState({select:r=>r.location.pathname}).replace(/\/$/,"");
 const items=[{to:"/app",label:"Início",icon:Home},{to:"/app/servers",label:"Servidores",icon:ServerIcon},{to:"/app/ativacao-aplicativos",label:"Ativar apps",icon:Smartphone},{to:"/app/subscription",label:"Plano",icon:Wallet}];
 return <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"><nav aria-label="Atalhos principais" className="flex items-stretch">{items.map(i=>{const active=i.to==="/app"?pathname==="/app":pathname===i.to||pathname.startsWith(i.to+"/");return <Link key={i.to} to={i.to} aria-current={active?"page":undefined} className={cn("flex min-h-[55px] min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium",active?"text-primary":"text-muted-foreground")}><span className={cn("rounded-xl px-2.5 py-1",active&&"bg-primary/15")}><i.icon size={20}/></span>{i.label}</Link>})}<MobileNav bottom/></nav></div>;
}
function SignOutButton(){
 const qc=useQueryClient(),navigate=useNavigate();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function signOut(){if(!backendConfig.apiBase||busy)return;setBusy(true);setError("");try{await cloudflareLogout(backendConfig.apiBase);clearVideoJobOnSignOut();await qc.cancelQueries();qc.clear();await navigate({to:"/auth",replace:true});}catch{setError("Não foi possível encerrar a sessão.");}finally{setBusy(false);}}
 return <><Button variant="ghost" className="w-full justify-start" disabled={busy} onClick={()=>void signOut()}><LogOut className="h-4 w-4 mr-2"/>Sair</Button>{error&&<p role="alert" className="text-xs">{error}</p>}</>;
}
export default function AppOutletShell(){
 const desktop=useSyncExternalStore(subscribeDesktop,desktopSnapshot,()=>false);
 return <div className="min-h-dvh flex min-w-0 bg-background text-foreground">{desktop&&<Sidebar/>}<div className="min-w-0 flex-1 flex flex-col"><Topbar/><main id="main-content" className="flex-1 min-w-0 w-full max-w-[1440px] mx-auto px-4 pt-5 pb-[calc(90px+env(safe-area-inset-bottom))] sm:px-6 lg:p-8"><Outlet/></main></div><BottomNav/></div>;
}
