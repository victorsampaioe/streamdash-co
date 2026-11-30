import {Link} from "@tanstack/react-router";
import {useState} from "react";
import {ArrowRight,CheckCircle2,Eye,Server,Smartphone,Sparkles} from "lucide-react";
import {PublicActivationCatalog} from "@/components/public-activation-catalog";
import {FootballModelGallery,OfficialBrandMark,type FootballModel} from "@/components/vitrine/football-model-gallery";
import {DemoServerCard} from "@/components/servers/dashboard-server-card-view";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";

function Subscribe({label="Assinar agora",outline=false}:{label?:string;outline?:boolean}){
 return <Link to="/app/subscription" className={"inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition "+(outline?"border border-sky-400/35 text-sky-300 hover:bg-sky-500/10":"bg-blue-600 text-white hover:bg-blue-500")}>{label}<ArrowRight size={16}/></Link>
}
function ExampleGallery(){
 const [model,setModel]=useState<FootballModel>("classic");
 const [expanded,setExpanded]=useState<{src:string;title:string}|null>(null);
 const examples=[
  {title:"Basquete",src:"/examples/demo-basquete.jpg",pending:false},
  {title:"UFC",src:"/examples/demo-ufc.jpg",pending:false},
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
    <div className="flex items-center gap-3"><OfficialBrandMark className="h-14 w-14 shrink-0"/><span className="text-xl font-extrabold tracking-tight text-white">Stream<span className="text-cyan-400">Monitor</span></span></div>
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
   <div className="w-full max-w-[480px]"><DemoServerCard/></div>
   <p className="text-xs text-muted-foreground">Dados simulados. Nenhum servidor real está sendo consultado.</p>
   <p className="text-xs text-muted-foreground">Assinantes ativos podem cadastrar seus próprios DNS e acompanhar as verificações automáticas minuto a minuto.</p>
  </section>
  <footer className="rounded-2xl border border-sky-400/30 bg-gradient-to-br from-blue-500/15 to-card p-6 text-center sm:p-9">
   <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400"/><h2 className="mt-2 text-2xl font-black">Comece agora</h2><p className="mt-2 text-sm text-muted-foreground">Ative todas as ferramentas do Stream Monitor.</p><p className="my-4 text-4xl font-black">R$ 25<span className="text-sm font-medium text-muted-foreground"> / mês</span></p><Subscribe label="Assinar e pagar por Pix"/>
  </footer>
 </div>;
}
