import {Link} from "@tanstack/react-router";
import {useState} from "react";
import {ArrowRight,CheckCircle2,Smartphone,Sparkles} from "lucide-react";
import {WelcomeDemoIntro,WelcomeOptionalWhatsApp} from "./welcome-demo-intro";
import {WhatsAppConversion} from "./whatsapp-conversion";
import {PublicActivationCatalog} from "@/components/public-activation-catalog";
import {FootballModelGallery,type FootballModel} from "@/components/vitrine/football-model-gallery";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";

function Subscribe({label="Assinar agora",outline=false}:{label?:string;outline?:boolean}){
 return <Link to="/app/subscription" className={"inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition "+(outline?"border border-sky-400/35 text-sky-300 hover:bg-sky-500/10":"bg-blue-600 text-white hover:bg-blue-500")}>{label}<ArrowRight size={16}/></Link>
}
function ExampleGallery(){
 const [model,setModel]=useState<FootballModel>("arena");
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
 return <div className="mx-auto max-w-6xl space-y-5 pb-12 sm:space-y-8 text-foreground" data-testid="unpaid-readonly-preview">
  <WelcomeDemoIntro activationHref="#ativacao-demo" bannersHref="#vitrines-demo" subscriptionHref="/app/subscription"/>
  <WelcomeOptionalWhatsApp renderConnection={close=><WhatsAppConversion embedded onSkip={close}/>}/>
  <section id="ativacao-demo" className="scroll-mt-8 space-y-4 rounded-2xl border border-sky-500/25 bg-card/60 p-4 sm:p-6">
   <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400"><Smartphone size={22}/></span><div><p className="text-xs font-bold uppercase tracking-wider text-sky-400">01 · Experimente</p><h2 className="text-xl font-black sm:text-2xl">Ativação de aplicativos</h2></div></div>
   <p className="text-sm text-muted-foreground">Consulte os preços reais das licenças e veja as opções de ativação. A licença do aplicativo é paga à parte.</p>
   <PublicActivationCatalog demo compact/>
  </section>
  <section id="vitrines-demo" className="scroll-mt-8 space-y-4 rounded-2xl border border-violet-500/25 bg-card/60 p-4 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400"><Sparkles size={22}/></span><div><p className="text-xs font-bold uppercase tracking-wider text-violet-400">02 · Divulgue sua revenda</p><h2 className="text-xl font-black sm:text-2xl">Vitrines e artes</h2></div></div><Subscribe outline label="Liberar vitrines"/></div>
   <p className="text-sm text-muted-foreground">Futebol, basquete, UFC e banners. Veja os modelos prontos e personalize com sua marca ao assinar.</p>
   <ExampleGallery/>
  </section>

  <footer className="rounded-2xl border border-sky-400/30 bg-gradient-to-br from-blue-500/15 to-card p-6 text-center sm:p-9">
   <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400"/><h2 className="mt-2 text-2xl font-black">Comece agora</h2><p className="mt-2 text-sm text-muted-foreground">Ative todas as ferramentas do Stream Monitor.</p><p className="my-4 text-4xl font-black">R$ 15<span className="text-sm font-medium text-muted-foreground"> / mês</span></p><Subscribe label="Assinar e pagar por Pix"/>
  </footer>
 </div>;
}
