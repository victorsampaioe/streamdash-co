import {useState} from "react";
import {Link,useNavigate} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Search,Smartphone,ShieldCheck,RefreshCw,ArrowRight,LockKeyhole} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useSubscription} from "@/hooks/use-subscription";
import {supabase} from "@/integrations/supabase/client";
type App={name:string;module:string|null;logoUrl:string|null;priceCents:number};
const money=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
async function loadCatalog():Promise<App[]>{
 const response=await fetch("https://streammonitor.site/api/public/activation-catalog",{headers:{Accept:"application/json"},cache:"no-store",credentials:"omit"});
 if(!response.ok)throw Error("Catálogo indisponível");
 const data=await response.json();
 if(!Array.isArray(data.items)||data.items.length>300||data.items.some((a:App)=>!a||typeof a.name!=="string"||!Number.isSafeInteger(a.priceCents)||a.priceCents<100))throw Error("Catálogo indisponível");
 return data.items;
}
// The dashboard is authenticated: use the same priced catalogue as real checkout.
// Public landing pages retain their isolated read-only endpoint.
async function loadDashboardCatalog():Promise<App[]>{
 const {data:{session}}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key)throw Error("Entre novamente.");
 const response=await fetch("https://streammonitor-app-activations.victorsampaio133.workers.dev/v1/catalog",{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error("Catálogo indisponível");
 const data=await response.json();
 if(!Array.isArray(data.items)||data.items.length>300||data.items.some((a:App)=>!a||typeof a.name!=="string"||!Number.isSafeInteger(a.priceCents)||a.priceCents<100))throw Error("Catálogo indisponível");
 return data.items.map((a:App)=>({name:a.name,module:a.module??null,logoUrl:a.logoUrl??null,priceCents:a.priceCents}));
}
type DemoAccess={allowed:boolean;kind:string;trialRemaining?:number;trialLimit?:number;expiresAt:string|null};
async function demoAccess():Promise<DemoAccess>{
 const {data:{session}}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key)throw Error("Entre novamente.");
 const r=await fetch("https://pagamentos.streammonitor.site/v1/pix/access",{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key},cache:"no-store"});
 if(!r.ok)throw Error("Não foi possível verificar o teste.");
 return r.json();
}
export function PublicActivationCatalog({demo=false}:{demo?:boolean}={}){
 const [term,setTerm]=useState(""),[selected,setSelected]=useState<App|null>(null),[visibleCount,setVisibleCount]=useState(24);
 const navigate=useNavigate();
 const access=useSubscription();
 const profile=access.data?.profile,sub=access.data?.subscription;
 const q=useQuery({queryKey:demo?["dashboard-activation-catalog",profile?.id]:["public-activation-catalog"],queryFn:demo?loadDashboardCatalog:loadCatalog,enabled:typeof window!=="undefined"&&(!demo||!!profile?.id),staleTime:30000,retry:1});
 const trial=useQuery({queryKey:["dashboard-demo-activation-access",profile?.id],queryFn:demoAccess,enabled:demo&&!!profile?.id,staleTime:0,refetchOnMount:"always",refetchOnWindowFocus:true,refetchInterval:15000,retry:1});
 const trialAvailable=trial.data?.allowed===true&&(trial.data.kind==="paid"||(trial.data.kind==="trial"&&(trial.data.trialRemaining??0)>0&&Date.parse(trial.data.expiresAt||"")>Date.now()));
 const trialBlocked=demo&&trial.isSuccess&&!trialAvailable;
 const eligible=access.isSuccess&&(profile?.role==="admin"||(["reseller","sub_reseller"].includes(profile?.role??"")&&Number(profile?.credits??0)>0)||(sub?.status==="active"&&["monthly","quarterly","yearly","basic","reseller"].includes(sub.plan)&&Date.parse(sub.expires_at)>Date.now()));
 const rows=q.data??[],filtered=rows.filter(a=>(a.name+" "+(a.module??"")).toLocaleLowerCase("pt-BR").includes(term.trim().toLocaleLowerCase("pt-BR")));
 const visibleRows=demo?filtered:filtered.slice(0,visibleCount);
 const destination=selected?"/app/ativacao-aplicativos?app="+encodeURIComponent(selected.name):"/app/ativacao-aplicativos";
 function select(app:App){if(demo){if(trialAvailable&&!trial.isError){void navigate({to:"/app/ativacao-aplicativos",search:{app:app.name}});return;}setSelected(app);return;}if((eligible||profile)&&!access.isError){void navigate({to:"/app/ativacao-aplicativos",search:{app:app.name}});return;}setSelected(app);}
 return <section id="catalogo" className="sm-blue-activation scroll-mt-4 space-y-3 sm:space-y-5" aria-labelledby={demo?undefined:"catalogo-titulo"} aria-label={demo?"Catálogo de aplicativos":undefined}>
  {!demo&&<header className="sm-blue-hero rounded-2xl px-4 py-4 text-white sm:px-7 sm:py-6"><p className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Stream Monitor · Licenças de aplicativos</p><h1 id="catalogo-titulo" className="mt-1 text-2xl font-extrabold tracking-tight sm:text-4xl">Ativação de <span className="text-cyan-300">aplicativos IPTV</span></h1><p className="mt-1 text-sm text-blue-100">Consulte os preços de licenças para revendedores: IBO Player, BOB Player, SmartOne e outros. Ativação via Pix pelo painel, sem cadastro para consultar o catálogo.</p><p className="mt-3 flex items-start gap-2 text-xs font-semibold text-cyan-200 sm:text-sm"><ShieldCheck size={17} className="shrink-0"/>Consulta grátis. Novos revendedores elegíveis têm 24 horas para experimentar 1 ativação. Licenças pagas pelo Pix. Depois, assinatura ativa ou créditos válidos de revenda.</p></header>}
  {demo&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/5 p-3"><div><p className="font-semibold text-emerald-400">{trial.isPending?"Verificando seu teste…":trial.isError?"Não foi possível verificar seu acesso":trialAvailable?"Seu teste está disponível":"Assinatura necessária para continuar"}</p><p className="text-xs text-muted-foreground">Novos cadastros elegíveis: 1 ativação em até 24 horas. Licença paga pelo Pix.</p></div>{trialBlocked&&<Link to="/app/subscription" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Assinar agora</Link>}{trial.isError&&<Button variant="outline" size="sm" onClick={()=>void trial.refetch()}>Verificar novamente</Button>}</div>}
  <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs font-medium text-slate-300 sm:text-sm">{q.isSuccess?rows.length+" aplicativos com preço cadastrado":"Consulte as licenças disponíveis"}</p><div className="flex w-full gap-2 sm:w-auto"><div className="relative flex-1 sm:w-80"><Search size={17} className="absolute left-3 top-3 text-muted-foreground"/><Input aria-label="Buscar aplicativo" placeholder="Buscar aplicativo..." value={term} onChange={e=>{setTerm(e.target.value);setVisibleCount(24)}} className="h-11 border-blue-400/30 bg-[#0a1d34] pl-9 text-white placeholder:text-slate-400"/></div><Button type="button" variant="outline" size="icon" aria-label="Atualizar catálogo" disabled={q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={17}/></Button></div></div>
  {q.isPending?<p role="status" className="py-6 text-muted-foreground">Carregando preços dos aplicativos...</p>:q.isError?<div role="alert" className="rounded-xl border p-5">Não foi possível consultar os preços agora. <Button variant="outline" onClick={()=>void q.refetch()}>Tentar novamente</Button></div>:filtered.length===0?<p className="py-6 text-muted-foreground">Nenhum aplicativo encontrado.</p>:<div className={"grid grid-cols-1 gap-2 min-[390px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 "+(demo?"max-h-[680px] overflow-y-auto p-1":"")}>{visibleRows.map((a,i)=><article key={a.name+"-"+i} className="sm-blue-card rounded-xl p-3 flex min-w-0 flex-col gap-3 sm:p-4"><div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center"><div className="sm-blue-card-logo flex h-12 w-12 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl bg-[#071221] p-1.5">{a.logoUrl?<img src={a.logoUrl} alt="" loading="lazy" decoding="async" width={64} height={64} referrerPolicy="no-referrer" className="h-full w-full rounded-lg object-contain" onError={e=>{e.currentTarget.style.display="none"}}/>:<Smartphone className="text-cyan-300" size={28}/>}</div><div className="min-w-0"><span className="text-[10px] font-semibold text-emerald-300">Licença de aplicativo</span><h3 className="break-words text-sm font-extrabold leading-tight sm:text-base">{a.name}</h3><p className="text-xs text-slate-300">{a.module??"Aplicativo"}</p></div></div><div className="mt-auto flex flex-col gap-2 border-t border-blue-300/20 pt-2 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[10px] text-blue-200">VALOR DA ATIVAÇÃO</p><p className="text-lg font-black sm:text-xl">{money(a.priceCents)}</p></div><Button type="button" className="sm-blue-cta h-9 w-full sm:w-auto" onClick={()=>select(a)}>{demo?(trialBlocked?"Assinar":"Testar"):"Ativar"} <ArrowRight size={16}/></Button></div></article>)}</div>}
  {!demo&&filtered.length>visibleRows.length&&<div className="flex justify-center py-3"><Button variant="outline" type="button" onClick={()=>setVisibleCount(n=>n+24)}>Ver mais aplicativos ({filtered.length-visibleRows.length} restantes)</Button></div>}
  <Dialog open={selected!==null} onOpenChange={open=>{if(!open)setSelected(null)}}><DialogContent className="max-w-[calc(100%-24px)] rounded-2xl border-blue-500/40 bg-[#0b1d33] text-white sm:max-w-md"><DialogHeader><DialogTitle className="flex items-center gap-2 pr-5"><LockKeyhole size={20} className="text-primary"/> {demo?(trial.isPending?"Verificando acesso":trial.isError?"Acesso indisponível":"Assinatura necessária"):access.isPending?"Verificando acesso":profile?"Conheça suas opções de ativação":"Entre ou cadastre-se para ativar"}</DialogTitle><DialogDescription>{demo?(trial.isError?"Não foi possível validar seu teste. Tente novamente.":trial.isPending?"Aguarde a verificação.":trial.data?.kind==="trial_limit"?"Você já utilizou sua ativação de teste. Assine o Stream Monitor para continuar.":"Seu teste não está disponível. Assine o Stream Monitor para ativar aplicativos."):<>{`Você pode consultar os preços sem cadastro. Para ativar ${selected?.name||"o aplicativo"}, entre ou cadastre-se. Novos revendedores elegíveis podem usar 1 ativação nas primeiras 24 horas, pagando a licença normalmente.`}</>}</DialogDescription></DialogHeader><div className="rounded-xl border border-primary/30 bg-primary/5 p-4"><p className="text-sm text-muted-foreground">Plano mensal Stream Monitor</p><p className="text-3xl font-bold">R$ 25,00<span className="text-sm font-normal"> / mês</span></p><p className="mt-2 text-xs text-muted-foreground">A licença de {selected?.name} custa {selected?money(selected.priceCents):""} e é paga separadamente. Nenhum pedido foi criado.</p></div><div className="grid gap-2">{(demo||profile)?<Link to="/app/subscription" className="sm-blue-cta inline-flex items-center justify-center rounded-xl px-4 py-3 font-bold">Ver planos e assinar</Link>:<Link to="/auth" search={{tab:"signup",redirect:destination}} className="sm-blue-cta inline-flex items-center justify-center rounded-xl px-4 py-3 font-bold">Criar cadastro gratuito</Link>}{demo?<Link to="/app/ativacao-aplicativos" className="inline-flex items-center justify-center rounded-xl border px-4 py-3 font-semibold">Meus pedidos e ativações</Link>:<a href={destination} className="inline-flex items-center justify-center rounded-xl border px-4 py-3 font-semibold">{profile?"Continuar no painel":"Já sou assinante · entrar"}</a>}<Button variant="ghost" onClick={()=>setSelected(null)}>Continuar vendo os preços</Button></div></DialogContent></Dialog>
 </section>;
}
