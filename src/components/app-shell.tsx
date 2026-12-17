import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { Activity, MessageCircle, LayoutDashboard, ServerIcon, Bell, Users, LogOut, Sun, Moon, Search, Plus, CreditCard, Gift, Radio, ShieldAlert, Trophy, Lock, Menu, Send, Bot, Sparkles, BookOpen, Globe, ShoppingBag, Zap, Gauge, Braces, Smartphone, Wallet, KeyRound, Film, ChevronDown, ChevronRight, Settings2 } from "lucide-react";
import { SubscriptionBanner } from "@/components/subscription/subscription-banner";
import { ConversionReminders } from "@/components/subscription/conversion-reminders";
import { TelegramBanner } from "@/components/telegram-banner";
import { UnpaidPreview } from "@/components/subscription/unpaid-preview";
import { WelcomeOffer } from "@/components/subscription/welcome-offer";
import { WhatsAppConversion } from "@/components/subscription/whatsapp-conversion";
import { WhatsAppArtConsent } from "@/components/alerts/whatsapp-art-consent";
import { isNewSignup } from "@/lib/first-month-offer";
import { useServerFn } from "@tanstack/react-start";
import { getFirstMonthOffer } from "@/lib/mercadopago.functions";
import {OfficialBrandMark} from "@/components/vitrine/football-model-gallery";



import { useEffect, useState, useSyncExternalStore, type ReactNode, createContext, useContext } from "react";
import {shellBackendNative,fetchNavigationAdminAccess,fetchUserRoles,fetchIsDesignerMaster,fetchIsAppPartner,signOutBackend} from "@/lib/backend/selected/shell-access";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetHeader } from "@/components/ui/sheet";
import { useTheme } from "@/components/theme-provider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSubscription } from "@/hooks/use-subscription";
import { cn } from "@/lib/utils";
import { isAdminMaster } from "@/lib/permissions";
import {DesignerAdminDialog} from "@/components/admin/designer-admin-dialog";
import {GlobalBrandSettingsDialog} from "@/components/vitrine/global-brand-settings-dialog";
const DesignerOpenContext=createContext<()=>void>(()=>{});
const BrandSettingsOpenContext=createContext<()=>void>(()=>{});

// Routes that keep working even after the subscription expires,
// so the user can always renew and see their status.
const ALWAYS_OPEN_PATHS = [
  "/app/subscription",
  "/app/whatsapp",
  "/app/indique",
  "/app/indique-mes",
  "/app/parceiro-aplicativo",
  "/app/ativacao-aplicativos",
  "/app/ajuda",
];

// Do not mount the desktop navigation tree (and its queries) on phones.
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

export function AppShell({ children }: { children: ReactNode }) {
  const desktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, () => false);
  const [designerOpen,setDesignerOpen]=useState(false);
  const [brandSettingsOpen,setBrandSettingsOpen]=useState(false);
  return (
    <DesignerOpenContext.Provider value={()=>setDesignerOpen(true)}><BrandSettingsOpenContext.Provider value={()=>setBrandSettingsOpen(true)}><div className="sm-app-shell min-h-dvh flex min-w-0 bg-background text-foreground">
      {desktop && <Sidebar />}
      <div className="sm-app-body flex-1 flex flex-col min-w-0">
        <Topbar />
        <ShellBanners />
        <main id="main-content" className="sm-command-content flex-1 min-w-0 px-4 py-5 sm:px-6 sm:py-7 xl:px-10 xl:py-9 max-w-[1720px] w-full mx-auto">{children}</main>
      </div>
      {designerOpen&&<DesignerAdminDialog open={designerOpen} onOpenChange={setDesignerOpen}/>}
      {brandSettingsOpen&&<GlobalBrandSettingsDialog open={brandSettingsOpen} onOpenChange={setBrandSettingsOpen}/>}
    </div></BrandSettingsOpenContext.Provider></DesignerOpenContext.Provider>
  );
}


/** The welcome offer is the only thing a brand-new unpaid signup sees, so the usual banners stay hidden then. */
function ShellBanners(){
  const {data}=useSubscription();
  const welcome=!!data&&data.isActive!==true&&!data.profile?.is_reseller&&isNewSignup(data.profile?.created_at);
  if(welcome)return null;
  return <><SubscriptionBanner /><TelegramBanner /><ConversionReminders /><WhatsAppArtConsent /></>;
}

function GatedOutlet() {
  const pathname=useRouterState({select:r=>r.location.pathname});
  const {data,isLoading,isError}=useSubscription();
  const {data:roles=[],isLoading:rolesLoading}=useQuery({
    queryKey:["user-roles"],
    queryFn:()=>fetchUserRoles(true),
  });
  const alwaysOpen=ALWAYS_OPEN_PATHS.some(p=>pathname===p||pathname.startsWith(p+"/"));
  if(alwaysOpen)return <Outlet/>;
  if(isLoading||rolesLoading)return <div className="py-12 text-center text-sm text-muted-foreground">Verificando sua assinatura...</div>;
  // Admin role comes from the server-verified role table; admin controls
  // must not disappear because an unrelated subscription read failed.
  if(roles.includes("admin"))return <Outlet/>;
  // Fail-closed: private tools must not render if account entitlement fails to load.
  if(isError)return <div className="mx-auto mt-8 max-w-lg rounded-xl border border-amber-500/25 bg-card p-6 text-center">
    <h2 className="text-lg font-bold">Não foi possível verificar sua assinatura</h2>
    <p className="mt-2 text-sm text-muted-foreground">Atualize a página ou tente novamente. Nenhuma operação foi realizada.</p>
    <Link to="/app/subscription" className="mt-4 inline-block text-sm font-semibold text-primary">Ver minha assinatura</Link>
  </div>;
  if(data?.isActive===true)return <Outlet/>;
  return <UnpaidGate isReseller={roles.includes("reseller")||roles.includes("sub_reseller")||!!data?.profile?.is_reseller}
    newSignupWithoutPlan={!data?.subscription&&isNewSignup(data?.profile?.created_at)}/>;
}
/**
 * Screen for an unpaid account, used by every gate (this shell and the outer
 * premium gate): the R$ 15 welcome offer for new signups, otherwise the
 * read-only preview.
 */
export function UnpaidLanding(){
  const {data}=useSubscription();
  const {data:roles=[]}=useQuery({queryKey:["user-roles"],queryFn:()=>fetchUserRoles(false)});
  return <UnpaidGate isReseller={roles.includes("reseller")||roles.includes("sub_reseller")||!!data?.profile?.is_reseller}
    newSignupWithoutPlan={!!data&&!data.subscription&&isNewSignup(data.profile?.created_at)}/>;
}
/** New signups that never paid see the R$ 15 welcome offer; everyone else sees the read-only preview.
 * Neither screen mounts live server lists, credentials, generation forms or reseller operations. */
function UnpaidGate({isReseller}:{isReseller:boolean;newSignupWithoutPlan:boolean}){
  // Either signal is enough to show the offer: this account's own data (created
  // since the launch, no subscription row) or the server check. The server
  // still decides the price when the Pix or card charge is created.
  const readOffer=useServerFn(getFirstMonthOffer);
  const {data:subscriptionData}=useSubscription();
  const {data:offer,isLoading}=useQuery({queryKey:["first-month-offer",subscriptionData?.profile?.id],queryFn:()=>readOffer(),enabled:!isReseller&&!!subscriptionData?.profile?.id,staleTime:60_000,retry:2});
  if(isReseller)return <UnpaidPreview/>;
  if(offer?.eligible===true)return <WelcomeSignupStep/>;
  if(isLoading)return <div className="py-12 text-center text-sm text-muted-foreground">Carregando...</div>;
  return <UnpaidPreview/>;
}
function WelcomeSignupStep(){
 const {data}=useSubscription();
 const key="sm:skip-whatsapp:"+String(data?.profile?.id||"");
 const [skipped,setSkipped]=useState(false);
 useEffect(()=>{try{setSkipped(sessionStorage.getItem(key)==="1");}catch{/* optional */}},[key]);
 if(skipped)return <WelcomeOffer/>;
 return <WhatsAppConversion onSkip={()=>{try{sessionStorage.setItem(key,"1");}catch{/* optional */}setSkipped(true);}}/>;
}
export function AppOutletShell() {
  return <AppShell><GatedOutlet /></AppShell>;
}


function useNavItems() {
  const { data: subData } = useSubscription();
  
  const { data: userRoles } = useQuery({
    queryKey: ["user-roles"],
    queryFn: () => fetchUserRoles(false),
  });

  // Confirme a autorização no servidor: não dependa apenas da leitura da tabela de papéis.
  // A rota protegida /app/admin continua validando o papel antes de liberar o acesso.
  const { data: navIsAdmin = false } = useQuery({
    queryKey: ["navigation-admin-access"],
    queryFn: fetchNavigationAdminAccess,
    staleTime: 120_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const { data: navIsMaster = false } = useQuery({
    queryKey: ["navigation-designer-master-access"],
    queryFn: fetchIsDesignerMaster,
    staleTime: 20_000,
    retry: false,
  });
  const {data:isAppPartner=false}=useQuery({
    queryKey:["app-partner-is-member"],
    queryFn:fetchIsAppPartner,staleTime:60000
  });
  const isResellerRole = userRoles?.includes('reseller') || userRoles?.includes('sub_reseller');
  const isResellerOrAdmin = navIsAdmin || isResellerRole || !!subData?.profile?.is_reseller;
  const isUnpaidPreview = !!subData && !subData.isActive && !isResellerOrAdmin && !isAppPartner;

  const canSetBrand=navIsAdmin||!!(subData?.isActive&&!subData.isTrial)||!!(isResellerRole&&Number(subData?.profile?.credits||0)>0);
  const brandSettingsItem={to:"/app/configuracoes#identidade-visual",label:"Identidade visual · Logo e WhatsApp",icon:Settings2};
  if(isAppPartner&&!isResellerOrAdmin){
    return [
      {to:"/app/parceiro-aplicativo",label:"Portal do Aplicativo",icon:Smartphone},
      {to:"/aplicativos",label:"Status dos Aplicativos",icon:Activity},
      {to:"/app/subscription",label:"Minha Assinatura",icon:CreditCard},
      ...(canSetBrand?[brandSettingsItem]:[])
    ];
  }

  const items = [

    ...(navIsAdmin ? [{ to: "/app/admin", label: "Admin · Central de controle", icon: Users }, { to: "/app/admin/telegram-guard", label: "Admin · Entregas Telegram", icon: Bell }] : []),

    ...(navIsAdmin ? [{ to: "/app/auditoria", label: "Auditoria Visual", icon: ShieldAlert }] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/observabilidade", label: "Admin · Central de Inteligência", icon: Gauge }] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/aplicativos-parceiros", label: "Admin · Parceiros de Apps", icon: Smartphone }] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/ativacoes", label: "Admin · Preços de Ativação", icon: Wallet }] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/whatsapp-ia", label: "Admin · WhatsApp IA", icon: MessageCircle }] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/whatsapp-pro", label: "Admin · WhatsApp IA PRO", icon: MessageCircle } ] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/radar-bloqueios", label: "Admin · Inteligência DNS", icon: ShieldAlert }] : []),

    ...(navIsAdmin && navIsMaster ? [{ to: "https://streammonitor.site/admin/designer-lab", label: "Designer IA Pro · Beta", icon: Sparkles }] : []),
    ...(navIsAdmin ? [{ to: "/vitrine-video", label: "Admin · Vitrine Vídeo MP4", icon: Sparkles }] : []),
    ...(navIsAdmin ? [{ to: "/app/admin/modelos-video", label: "Admin · Biblioteca de Vídeos", icon: Sparkles }] : []),
    { to: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
    ...(!shellBackendNative?[{to:"/app/sorteios",label:"Sorteios",icon:Gift}]:[]),
    { to: "/app/ativacao-aplicativos", label: "Ativação de Aplicativos", icon: Smartphone },
    { to: "/app/tvplus-express", label: "TV+ Express · Códigos", icon: KeyRound },
    { to: "/app/ativacao-anual", label: "Ativação Anual · Novidade", icon: KeyRound },
    { to: "/app/servers", label: "Servidores", icon: ServerIcon },
    { to: "/app/central", label: "Central Inteligente", icon: ShieldAlert },
    { to: "/app/falhas", label: "Radar de Falhas", icon: Gauge },
    { to: "/app/radar-bloqueios", label: "Radar Inteligente DNS", icon: ShieldAlert },
    { to: "/app/alerts", label: "Alertas", icon: Bell },
    { to: "/app/whatsapp", label: "WhatsApp Automático", icon: MessageCircle },
    { to: "/app/whatsapp-pro", label: "WhatsApp IA PRO · Novo", icon: Bot },
    { to: "/app/diagnostico", label: "Diagnóstico", icon: Activity },

    { to: "/app/radar", label: "Radar Brasil", icon: Radio },

    
    
    { to: "/app/ranking", label: "Ranking", icon: Trophy },
    { to: "/app/performance", label: "Performance", icon: Gauge },
    { to: "/app/achievements", label: "Conquistas", icon: Trophy },
    { to: "/app/indique", label: "Indique e Ganhe · 30%", icon: Gift },
    ...(!shellBackendNative?[{to:"/app/indique-mes",label:"Indique e Ganhe 1 mês grátis",icon:Gift}]:[]),
    { to: "/aplicativos", label: "Status dos Aplicativos", icon: Smartphone },
    ...(isAppPartner ? [{to:"/app/parceiro-aplicativo",label:"Portal de Parceiros",icon:Wallet}] : []),


  ];

  if (isResellerOrAdmin) {
    items.push({ to: "/app/reseller", label: "Painel Revendedor", icon: ShoppingBag });
    items.push({ to: "/app/pagina", label: "Minha Página", icon: Globe });
    items.push({ to: "/app/central-clientes", label: "Ajuda para Clientes", icon: BookOpen });
    items.push({ to: "/app/evidencias", label: "Biblioteca de Evidências", icon: BookOpen });
    // Compra de créditos permanece acessível dentro do fluxo de assinatura,
    // mas não aparece como atalho público no menu.
  } else {
    items.push({ to: "/app/subscription", label: "Minha Assinatura", icon: CreditCard });
  }
  
  // Unpaid accounts may browse the MARKETING PREVIEW of reseller features
  // without mounting any premium route data or generation forms.
  if (isUnpaidPreview) {
    items.push({ to: "/app/pagina", label: "Minha Página · demonstração", icon: Globe });
    items.push({ to: "/app/central-clientes", label: "Ajuda para Clientes · demonstração", icon: BookOpen });
    items.push({ to: "/app/evidencias", label: "Evidências · demonstração", icon: BookOpen });
  }

  // Todos podem conhecer as vitrines na demonstração; ações de criação e
  // exportação continuam protegidas pelo gate de assinatura no backend.
  // Sports tools use the same server-side entitlement gate as the other vitrines.
  // A paid subscriber need not hold an administrative reseller role.
  const hasSportsAccess = navIsAdmin || subData?.isActive === true;
  const sportsSuffix = subData && !hasSportsAccess ? " · demonstração" : "";
  items.push({ to: "/vitrine-futebol", label: "Vitrine IA Futebol" + (sportsSuffix || " · 3 modelos"), icon: Trophy });
  items.push({ to: "/vitrine-basquete", label: "Vitrine Basquete" + (sportsSuffix || " · Arena"), icon: Trophy });
  items.push({ to: "/vitrine-ufc", label: "Vitrine UFC" + (sportsSuffix || " · Octógono"), icon: Trophy });
  items.push({ to: "/vitrine-precos", label: "Vitrine Tabela de Preços", icon: Sparkles });
  items.push({ to: "/vitrine-banner", label: "Vitrine Banner · ilimitada", icon: Sparkles });
  if(!shellBackendNative)items.push({to:"/vitrine-noticias",label:"Vitrine de Notícias",icon:Sparkles});
  items.push({ to: "/vitrine-ai", label: "Vitrine IA · 5 por dia", icon: Sparkles });
  items.push({ to: "/vitrine-video-modelos", label: "Vitrine Vídeos · Minha Marca", icon: Sparkles });
  items.push({to:"/promocao-natal",label:"Promoção de Natal · Novo",icon:Gift});
  items.push({to:"/destaques-da-semana",label:"Destaques da Semana · Novo",icon:Film});
  if(canSetBrand)items.push(brandSettingsItem);
  items.push({ to: "/app/ajuda", label: "Central de Ajuda", icon: BookOpen });

  return items;
}

// Stable route-based grouping: each available destination is displayed exactly once.
const MAIN_NAV=[
 {to:"/app",label:"Início"},
 {to:"/app/ativacao-aplicativos",label:"Ativar aplicativos"},
 {to:"/app/tvplus-express",label:"TV+ Express"},
 {to:"/app/ativacao-anual",label:"Ativação anual"},
 {to:"/app/sorteios",label:"Sorteios"},
 {to:"/app/servers",label:"Meus servidores"},
] as const;
const NAV_GROUPS=[
 {name:"Artes e vitrines",icon:Sparkles,routes:["/vitrine-futebol","/vitrine-basquete","/vitrine-ufc","/vitrine-precos","/vitrine-banner","/vitrine-noticias","/vitrine-ai","/vitrine-video-modelos"]},
 {name:"Gerador de promoções",icon:Film,routes:["/promocao-natal","/destaques-da-semana"]},
 {name:"Monitoramento DNS",icon:Activity,routes:["/app/falhas","/app/radar-bloqueios","/app/diagnostico","/app/performance","/app/ranking","/aplicativos","/app/evidencias"]},
 {name:"Inteligência e conteúdo",icon:Film,routes:["/app/central","/app/radar"]},
 {name:"Minha revenda",icon:ShoppingBag,routes:["/app/reseller","/app/pagina","/app/central-clientes","/app/indique","/app/achievements","/app/parceiro-aplicativo"]},
 {name:"Minha conta",icon:Settings2,routes:["/app/subscription","/app/configuracoes#identidade-visual","/app/ajuda"]},
] as const;
const SHORT_LABELS:Record<string,string>={
 "/vitrine-futebol":"Futebol","/vitrine-basquete":"Basquete","/vitrine-ufc":"UFC","/vitrine-precos":"Tabela de preços","/vitrine-banner":"Banners de filmes e séries","/vitrine-noticias":"Notícias","/vitrine-ai":"Artes com IA","/vitrine-video-modelos":"Vídeos personalizados",
 "/app/radar-bloqueios":"Radar DNS","/app/central":"Central inteligente","/app/radar":"Radar Brasil","/app/inteligencia":"Inteligência de conteúdo","/app/conteudo-servidor":"Catálogo do servidor",
 "/app/sorteios":"Sorteios","/app/configuracoes#identidade-visual":"Minha logo e WhatsApp","/app/ajuda":"Ajuda e suporte","/app/subscription":"Minha assinatura","/app/reseller":"Painel de revenda","/app/pagina":"Minha página",
};
function NavList({onNavigate}:{onNavigate?:()=>void}){
 const pathname=useRouterState({select:r=>r.location.pathname});
 const items=useNavItems();
 const openDesigner=useContext(DesignerOpenContext),openBrandSettings=useContext(BrandSettingsOpenContext);
 const matches=(to:string)=>to==="/app"?pathname==="/app":pathname===to||pathname.startsWith(to+"/");
 const direct=MAIN_NAV.flatMap(entry=>{const item=items.find(it=>it.to===entry.to);return item?[{...item,label:entry.label}]:[]});
 const telegramSetup=items.find(i=>i.to==="/app/alerts");
 const whatsappSetup=items.find(i=>i.to==="/app/whatsapp");
 const proItem=items.find(i=>i.to==="/app/whatsapp-pro");
 const monthItem=items.find(i=>i.to==="/app/indique-mes");
 const used=new Set([...direct.map(i=>i.to),...(whatsappSetup?[whatsappSetup.to]:[]),...(telegramSetup?[telegramSetup.to]:[]),...(proItem?[proItem.to]:[]),...(monthItem?[monthItem.to]:[])]);
 const groups=NAV_GROUPS.map(g=>({...g,items:g.routes.flatMap(to=>{const item=items.find(it=>it.to===to&&!used.has(to));if(!item)return [];used.add(to);return [{...item,label:SHORT_LABELS[to]||item.label.replace(/ · demonstração$/,"")}];})}));
 const remaining=items.filter(i=>!used.has(i.to));
 const admin=remaining.filter(i=>i.to.startsWith("/app/admin")||i.to==="/app/auditoria"||i.to==="/vitrine-video"||i.to.includes("/admin/designer-lab"));
 const other=remaining.filter(i=>!admin.includes(i));
 const allGroups=[...groups,{name:"Administração",icon:ShieldAlert,items:admin},{name:"Outras ferramentas",icon:Menu,items:other}].filter(g=>g.items.length);
 const activeGroup=allGroups.find(g=>g.items.some(i=>matches(i.to)))?.name||null;
 const [open,setOpen]=useState<string|null>(activeGroup);
 useEffect(()=>{setOpen(activeGroup)},[activeGroup]);
 function renderItem(it:typeof items[number],nested=false){
  const active=matches(it.to);
  const cls=cn("sm-command-nav-item group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary",active?"bg-primary/15 text-primary font-semibold":"text-sidebar-foreground/80 hover:bg-sidebar-accent/65 hover:text-sidebar-foreground",nested&&"text-xs",it.to==="/app/sorteios"&&!active&&"border border-amber-400/25 bg-amber-400/10 text-amber-300 hover:bg-amber-400/15 hover:text-amber-200");
  const content=<><it.icon className="h-4 w-4 shrink-0"/><span className="min-w-0 flex-1">{it.label}</span></>;
  if(it.to==="/app/admin#noticias")return <a key={it.to} href={it.to} className={cls} onClick={onNavigate}>{content}</a>;
  if(it.to==="/app/configuracoes#identidade-visual")return <button type="button" key={it.to} className={cls} onClick={()=>{onNavigate?.();openBrandSettings()}}>{content}</button>;
  if(it.to==="https://streammonitor.site/admin/designer-lab")return <button type="button" key={it.to} className={cls} onClick={()=>{onNavigate?.();openDesigner()}}>{content}</button>;
  return <Link key={it.to} to={it.to} aria-current={active?"page":undefined} onClick={onNavigate} className={cls}>{content}</Link>;
 }
 return <nav className="sm-command-nav flex-1 space-y-1 px-3 py-4" aria-label="Navegação principal">
  {whatsappSetup&&<Link to="/app/whatsapp" aria-current={matches("/app/whatsapp")?"page":undefined} onClick={onNavigate} className={cn("relative mb-3 flex items-center gap-3 rounded-2xl border border-emerald-400/60 bg-gradient-to-br from-emerald-500/25 via-emerald-500/10 to-emerald-400/5 px-3 py-3.5 shadow-[0_0_18px_rgba(16,185,129,0.12)] transition hover:from-emerald-500/35 focus-visible:outline-2 focus-visible:outline-primary",matches("/app/whatsapp")&&"ring-2 ring-emerald-400/65")}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/20 text-emerald-300"><MessageCircle className="h-6 w-6"/></span><span className="min-w-0 flex-1"><span className="block text-[13px] font-black leading-tight text-sidebar-foreground">WhatsApp Automático</span><span className="mt-1 block text-[11px] leading-snug text-sidebar-foreground/80">Configure suas artes, alertas e avisos</span><span className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-400 px-2 py-1 text-[10px] font-bold text-emerald-950"><Settings2 className="h-3 w-3"/> Configurar agora</span></span><ChevronRight className="h-4 w-4 shrink-0 text-emerald-400"/></Link>}
  {monthItem&&<Link to="/app/indique-mes" aria-current={matches("/app/indique-mes")?"page":undefined} onClick={onNavigate} className={cn("relative mb-3 flex items-center gap-3 rounded-xl border border-amber-400/45 bg-gradient-to-r from-amber-500/20 to-emerald-500/10 px-3 py-3 transition hover:from-amber-500/30 focus-visible:outline-2 focus-visible:outline-primary",matches("/app/indique-mes")&&"ring-1 ring-amber-400/60")}><Gift className="h-5 w-5 shrink-0 text-amber-300"/><span className="min-w-0 flex-1"><span className="block text-[13px] font-bold text-amber-300">Indique e Ganhe 1 mês grátis</span><span className="mt-0.5 block text-[11px] text-sidebar-foreground/70">Ganhe 30 dias por indicação paga</span></span><ChevronRight className="h-4 w-4 shrink-0 text-amber-300"/></Link>}
  {proItem&&<Link to="/app/whatsapp-pro" aria-current={matches("/app/whatsapp-pro")?"page":undefined} onClick={onNavigate} className={cn("relative mb-3 flex items-center gap-3 overflow-hidden rounded-xl border border-emerald-400/40 bg-gradient-to-r from-emerald-500/20 to-emerald-400/5 px-3 py-3 text-left transition hover:from-emerald-500/30 focus-visible:outline-2 focus-visible:outline-primary",matches("/app/whatsapp-pro")&&"ring-1 ring-emerald-400/60")}><Bot className="h-5 w-5 shrink-0 text-emerald-400"/><span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-[13px] font-bold text-emerald-300">WhatsApp IA PRO<span className="rounded-full bg-emerald-400 px-1.5 py-px text-[9px] font-black uppercase text-black">Novo</span></span><span className="mt-0.5 block text-[11px] text-sidebar-foreground/70">Seu número com IA 24h e central de atendimento</span></span><ChevronRight className="h-4 w-4 shrink-0 text-emerald-400"/></Link>}
  {direct.length>0&&<><p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-sidebar-foreground/50">Acesso rápido</p>{direct.map(i=>renderItem(i))}<div className="my-3 border-t border-sidebar-border"/></>}
  {telegramSetup&&<Link to="/app/alerts" aria-current={matches("/app/alerts")?"page":undefined} onClick={onNavigate} className={cn("mb-3 flex items-center gap-3 rounded-xl border border-sky-400/30 bg-sky-400/10 px-3 py-3 text-left transition hover:bg-sky-400/20 focus-visible:outline-2 focus-visible:outline-primary",matches("/app/alerts")&&"ring-1 ring-sky-400/50")}><Send className="h-5 w-5 shrink-0 text-sky-400"/><span className="min-w-0 flex-1"><span className="block text-[13px] font-bold text-sky-300">Alertas e Telegram</span><span className="mt-0.5 block text-[11px] text-sidebar-foreground/70">Quedas, lembretes e ativações</span></span><ChevronRight className="h-4 w-4 shrink-0 text-sky-400"/></Link>}
  {allGroups.map(g=><div key={g.name}>
   <button type="button" aria-expanded={open===g.name} onClick={()=>setOpen(v=>v===g.name?null:g.name)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-sidebar-foreground/85 hover:bg-sidebar-accent/60 focus-visible:outline-2 focus-visible:outline-primary"><g.icon className="h-4 w-4 shrink-0"/><span className="flex-1">{g.name}</span>{open===g.name?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button>
   {open===g.name&&<div className="ml-5 space-y-0.5 border-l border-sidebar-border pl-2">{g.items.map(i=>renderItem(i,true))}</div>}
  </div>)}
 </nav>;
}

function Sidebar() {
  return (
    <aside className="sm-command-sidebar hidden lg:flex w-[272px] xl:w-[290px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="p-6 flex items-center gap-3 border-b border-sidebar-border">
        <OfficialBrandMark className="h-10 w-10 shrink-0"/>
        <div className="leading-tight"><div className="font-extrabold tracking-tight">stream<span className="text-primary">monitor</span></div><div className="text-[10px] uppercase tracking-[.2em] text-sky-300/80">MEU PAINEL</div></div>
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
            <OfficialBrandMark className="h-8 w-8 shrink-0"/>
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

function Topbar() {
  const { theme, toggle } = useTheme();
  const { data: canOpenAdmin } = useQuery({
    queryKey: ["navigation-admin-access"],
    queryFn: fetchNavigationAdminAccess,
    staleTime: 120_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  return (
    <header className={["sm-command-topbar sticky top-0 z-30 flex min-h-[72px] items-center gap-2 border-b px-4 backdrop-blur-xl lg:px-8", theme === "dark" ? "border-sky-400/15 bg-[#071326]/95 text-slate-100 shadow-[0_12px_35px_-25px_rgba(14,165,233,.35)]" : "border-border/60 bg-background/95"].join(" ")}>
      <MobileNav />
      <div className="flex min-w-0 items-center gap-2 lg:hidden">
        <Activity className="h-6 w-6 shrink-0 text-sky-400 drop-shadow-[0_0_9px_rgba(56,189,248,.45)]" />
        <span className="truncate text-sm font-extrabold tracking-tight min-[390px]:text-base">Stream <span className="font-semibold text-sky-400">Monitor</span></span>
      </div>
      <div className="hidden lg:flex flex-1 items-center gap-2 text-xs font-medium text-muted-foreground"><span className="h-2 w-2 rounded-full bg-primary" /> Stream Monitor · Meu painel</div>
      <div className="flex-1 lg:hidden" />
      <div className="flex items-center gap-1 sm:gap-2">
        {canOpenAdmin && <Link to="/app/admin" aria-label="Abrir painel administrativo">
          <Button size="sm" variant="outline" className="h-10 gap-1.5 rounded-xl border-sky-400/25 bg-sky-400/[0.06] text-sky-300 hover:bg-sky-400/15">
            <ShieldAlert className="h-4 w-4" /><span className="hidden sm:inline">Admin</span>
          </Button>
        </Link>}
        <Link to="/app/servers/new">
          <Button size="sm" className="h-10 rounded-xl border border-sky-300/30 bg-gradient-to-br from-blue-500 to-blue-700 px-2.5 text-white shadow-[0_7px_25px_-10px_rgba(37,99,235,.85)] hover:from-blue-400 hover:to-blue-600 sm:px-3">
            <Plus className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline">Novo servidor</span>
          </Button>
        </Link>
        <Button variant="ghost" size="icon" onClick={toggle} aria-label="Alternar tema" className="h-10 w-10 rounded-xl border border-sky-400/15 bg-sky-400/[0.04] text-slate-300 hover:bg-sky-400/15">
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}

function SignOutButton() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await signOutBackend();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <Button variant="ghost" className="w-full justify-start" onClick={signOut}>
      <LogOut className="h-4 w-4 mr-2" /> Sair
    </Button>
  );
}

// Small helper so pages don't reimplement search input
export function SearchInput({ value, onChange, placeholder = "Buscar..." }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9 pr-3 h-9 rounded-md bg-input border border-border w-full sm:w-64 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}
