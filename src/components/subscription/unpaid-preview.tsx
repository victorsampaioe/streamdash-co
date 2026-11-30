import {Link} from "@tanstack/react-router";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Activity,ArrowRight,CheckCircle2,CreditCard,Eye,Film,Globe,Lock,Server,Smartphone,Sparkles,Trophy,Wifi} from "lucide-react";
import {PublicActivationCatalog} from "@/components/public-activation-catalog";
import {FootballModelGallery,OFFICIAL_LOGO,officialLogo,readDataUrl,type FootballModel} from "@/components/vitrine/football-model-gallery";
import {readArenaBackground} from "@/lib/vitrine-basketball-background-client";
import {drawBasketballPng,drawUfcPng} from "@/lib/vitrine-football-canvas-fallback";
import {offlineFootballFlag} from "@/lib/vitrine-football-offline-flags";
import type {FootballMatch} from "@/lib/vitrine-football.functions";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";

const sampleDay="2026-11-17";
function sampleMatch(id:string,home:string,away:string,league:string,time:string,homeBadge="",awayBadge=""):FootballMatch{
 return {id,home,away,homeId:id+"-home",awayId:id+"-away",homeBadge,awayBadge,league,time,iso:"",day:sampleDay,broadcasts:["Canal 1"]};
}
async function sportExample(sport:"basketball"|"ufc"){
 const [logo,template]=await Promise.all([officialLogo(),readArenaBackground(sport)]);
 if(!template.background)throw Error("Fundo indisponível");
 const url=URL.createObjectURL(template.background);
 try{
  const matches=sport==="basketball"?[
   sampleMatch("b1","Brasil","Argentina","Basquete · Exemplo","19:00",offlineFootballFlag("br"),offlineFootballFlag("ar")),
   sampleMatch("b2","Espanha","França","Basquete · Exemplo","21:00",offlineFootballFlag("es"),offlineFootballFlag("fr")),
  ]:[sampleMatch("u1","Lutador A","Lutador B","Card principal · Exemplo","22:00"),sampleMatch("u2","Lutador C","Lutador D","Card principal · Exemplo","23:00")];
  const image=await (sport==="basketball"?drawBasketballPng:drawUfcPng)({matches,day:sampleDay,accent:"#146df2",logo,contact:"",name:"Stream Monitor",filename:"exemplo.png",basketballBackground:url},true);
  return await readDataUrl(image);
 }finally{URL.revokeObjectURL(url)}
}
function Subscribe({label="Assinar agora",outline=false}:{label?:string;outline?:boolean}){
 return <Link to="/app/subscription" className={"inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition "+(outline?"border border-sky-400/35 text-sky-300 hover:bg-sky-500/10":"bg-blue-600 text-white hover:bg-blue-500")}>{label}<ArrowRight size={16}/></Link>
}
function ExampleGallery(){
 const [model,setModel]=useState<FootballModel>("classic");
 const [expanded,setExpanded]=useState<{src:string;title:string}|null>(null);
 const basket=useQuery({queryKey:["unpaid-demo-sports","basketball"],queryFn:()=>sportExample("basketball"),staleTime:600000,retry:1});
 const ufc=useQuery({queryKey:["unpaid-demo-sports","ufc"],queryFn:()=>sportExample("ufc"),staleTime:600000,retry:1});
 const examples=[
  {title:"Basquete",src:basket.data,pending:basket.isPending},
  {title:"UFC",src:ufc.data,pending:ufc.isPending},
  {title:"Fim de jogo",src:"/examples/futebol-20261117-03-final.jpg",pending:false},
  {title:"Vitrine Banner · filmes e séries",src:"/examples/vitrine-banner-lancamento-20261115.jpg",pending:false},
  {title:"Vitrine Banner · dispositivos",src:"/examples/vitrine-banner-dispositivos.svg",pending:false},
 ];
 return <div className="space-y-4">
  <FootballModelGallery value={model} onChange={setModel} readOnly/>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
   {examples.map(item=><button key={item.title} type="button" disabled={!item.src} onClick={()=>item.src&&setExpanded({src:item.src,title:item.title})} className="overflow-hidden rounded-xl border border-border/70 bg-background/60 p-2 text-left hover:border-sky-400/50 disabled:cursor-default">
    <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-lg bg-slate-950">{item.src?<img src={item.src} alt={"Exemplo de "+item.title} loading="lazy" className="h-full w-full object-contain"/>:<span className="p-3 text-center text-xs text-muted-foreground">{item.pending?"Preparando exemplo…":"Exemplo indisponível"}</span>}</div>
    <p className="p-2 text-sm font-bold">{item.title}</p>
   </button>)}
  </div>
  <p className="text-xs text-muted-foreground">As imagens são ilustrativas e não representam agenda esportiva ao vivo. As ferramentas de criação ficam disponíveis após assinar.</p>
  <Dialog open={!!expanded} onOpenChange={open=>{if(!open)setExpanded(null)}}><DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-xl"><DialogHeader><DialogTitle>{expanded?.title} · Exemplo</DialogTitle></DialogHeader>{expanded&&<img src={expanded.src} alt={expanded.title} className="mx-auto max-h-[75dvh] w-full object-contain"/>}</DialogContent></Dialog>
 </div>
}
export function UnpaidPreview(){
 return <div className="mx-auto max-w-6xl space-y-8 pb-12 text-foreground" data-testid="unpaid-readonly-preview">
  <header className="relative overflow-hidden rounded-3xl border border-sky-400/30 bg-gradient-to-br from-[#102b50] via-[#0b1b34] to-[#071120] p-6 sm:p-9">
   <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl"/>
   <div className="relative space-y-3">
    <img src={OFFICIAL_LOGO} alt="Stream Monitor" className="h-14 w-36 object-contain object-left" onError={e=>{e.currentTarget.hidden=true}}/>
    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300"><Eye size={16}/> Modo demonstração</p>
    <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">Conheça o Stream Monitor na prática</h1>
    <p className="max-w-xl text-sm text-blue-100 sm:text-base">Ative aplicativos, crie artes para seus clientes e acompanhe seus servidores em um só lugar.</p>
    <div className="flex flex-wrap gap-3 pt-2"><a href="#ativacao-demo" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-300"><Smartphone size={17}/> Testar ativação</a><Subscribe label="Já quero assinar · R$ 25/mês"/></div>
   </div>
  </header>
  <section id="ativacao-demo" className="scroll-mt-8 space-y-4 rounded-2xl border border-sky-500/25 bg-card/60 p-4 sm:p-6">
   <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400"><Smartphone size={22}/></span><div><p className="text-xs font-bold uppercase tracking-wider text-sky-400">01 · Experimente</p><h2 className="text-xl font-black sm:text-2xl">Ativação de aplicativos</h2></div></div>
   <p className="text-sm text-muted-foreground">Escolha seu aplicativo e experimente uma ativação. Na próxima compra, assine para continuar. A licença é paga normalmente pelo Pix.</p>
   <PublicActivationCatalog demo/>
  </section>
  <section id="vitrines-demo" className="scroll-mt-8 space-y-4 rounded-2xl border border-violet-500/25 bg-card/60 p-4 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400"><Sparkles size={22}/></span><div><p className="text-xs font-bold uppercase tracking-wider text-violet-400">02 · Divulgue sua revenda</p><h2 className="text-xl font-black sm:text-2xl">Vitrines e artes</h2></div></div><Subscribe outline label="Liberar vitrines"/></div>
   <p className="text-sm text-muted-foreground">Futebol, basquete, UFC e banners. Veja os modelos prontos e personalize com sua marca ao assinar.</p>
   <ExampleGallery/>
  </section>
  <section id="dns-demo" className="space-y-4 rounded-2xl border border-sky-500/25 bg-card/60 p-4 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400"><Server size={22}/></span><div><p className="text-xs font-bold uppercase tracking-wider text-sky-400">03 · Acompanhe sua operação</p><h2 className="text-xl font-black sm:text-2xl">Monitoramento DNS</h2></div></div><Subscribe outline label="Monitorar meus DNS"/></div>
   <p className="text-sm text-muted-foreground">Veja a disponibilidade dos seus servidores, a latência e receba alertas pelo Telegram.</p>
   <div className="overflow-hidden rounded-2xl border border-sky-500/25 bg-[#09182a] text-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 p-4"><div className="flex items-center gap-3"><span className="rounded-xl bg-sky-400/10 p-2.5 text-sky-300"><Server size={22}/></span><div><p className="font-bold">Servidor exemplo</p><p className="font-mono text-xs text-slate-400">servidor.example</p></div></div><span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-300">● Online · simulação</span></div>
    <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">{[{label:"DNS",value:"Resolvendo",icon:Globe},{label:"Latência",value:"42 ms",icon:Activity},{label:"SSL",value:"Válido · 72 dias",icon:Lock},{label:"Health Score",value:"98 / 100",icon:Wifi}].map(item=><div key={item.label} className="rounded-xl border border-sky-400/15 bg-slate-950/40 p-3"><p className="flex items-center gap-1.5 text-xs text-slate-400"><item.icon size={14}/>{item.label}</p><p className="mt-2 text-sm font-bold text-slate-100">{item.value}</p></div>)}</div>
    <div className="px-4 pb-4"><div className="flex justify-between text-xs text-slate-400"><span>Histórico ilustrativo de disponibilidade</span><span>24 h</span></div><div className="mt-2 flex gap-1" aria-label="Histórico demonstrativo">{Array.from({length:48},(_,i)=><span key={i} className={"h-5 flex-1 rounded-sm "+(i===17?"bg-amber-400/70":"bg-emerald-400/70")}/>)}</div></div>
    <p className="border-t border-sky-400/15 p-3 text-xs text-slate-400">Dados simulados. Nenhum servidor real está sendo consultado.</p>
   </div>
   <p className="text-xs text-muted-foreground">Assinantes ativos podem cadastrar seus próprios DNS e acompanhar as verificações automáticas minuto a minuto.</p>
  </section>
  <footer className="rounded-2xl border border-sky-400/30 bg-gradient-to-br from-blue-500/15 to-card p-6 text-center sm:p-9">
   <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400"/><h2 className="mt-2 text-2xl font-black">Comece agora</h2><p className="mt-2 text-sm text-muted-foreground">Ative todas as ferramentas do Stream Monitor.</p><p className="my-4 text-4xl font-black">R$ 25<span className="text-sm font-medium text-muted-foreground"> / mês</span></p><Subscribe label="Assinar e pagar por Pix"/>
  </footer>
 </div>;
}
