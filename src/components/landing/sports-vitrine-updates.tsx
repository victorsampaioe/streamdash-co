import {Link} from "@tanstack/react-router";
import {ArrowRight,CheckCircle2,Sparkles} from "lucide-react";

const examples=[
 {title:"Futebol · Principais jogos",image:"/home-media/football-blue.webp",alt:"Exemplo de arte Principais Jogos do Dia, tema azul, com jogador e cinco confrontos",color:"border-blue-400/35",tag:"MODELO JOGOS DO DIA",desc:"Escudos, confrontos, horários e canais em um layout profissional.",href:"/vitrine-futebol" as const},
 {title:"Futebol · Jogos de hoje",image:"/home-media/football-red.webp",alt:"Exemplo de arte Jogos de Hoje, tema vermelho, com jogador e programação",color:"border-red-400/35",tag:"MODELO CARDS",desc:"Destaque do dia, identidade visual e programação organizada.",href:"/vitrine-futebol" as const},
 {title:"UFC Premium",image:"/home-media/ufc.webp",alt:"Exemplo da agenda UFC Premium com fotos dos lutadores e luta principal em destaque",color:"border-red-400/35",tag:"NOVO UFC PREMIUM",desc:"Luta principal, fotos dos lutadores, local e agenda da semana quando houver evento.",href:"/vitrine-ufc" as const},
];
export function SportsVitrineUpdates(){
 return <section id="novidades-basquete-ufc" aria-labelledby="novidades-esportes-titulo" className="relative overflow-hidden border-y border-blue-400/20 bg-gradient-to-b from-[#050e20] via-[#0b1c34] to-[#061124] py-12 text-white sm:py-20">
  <div className="mx-auto max-w-7xl px-4 sm:px-6">
   <div className="mx-auto mb-9 max-w-3xl text-center">
    <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"><Sparkles size={15}/> Novos modelos disponíveis</div>
    <h2 id="novidades-esportes-titulo" className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">A sua vitrine esportiva ficou <span className="text-cyan-300">ainda mais completa.</span></h2>
    <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-lg">Conheça os novos modelos de Futebol, Basquete e UFC. Crie artes profissionais com sua identidade visual e compartilhe com seus clientes.</p>
   </div>
   <div className="grid gap-5 md:grid-cols-3">
    {examples.map(e=><article key={e.image} className={"group flex flex-col overflow-hidden rounded-3xl border bg-[#101a2b] p-3 shadow-xl sm:p-4 "+e.color}>
     <div className="relative flex min-w-0 items-center justify-center overflow-hidden rounded-2xl bg-[#050c18]"><img src={e.image} alt={e.alt} width={900} height={1200} loading="lazy" decoding="async" fetchPriority="low" className="aspect-[3/4] w-full object-contain transition-transform duration-500 group-hover:scale-[1.015]" /></div>
     <div className="flex flex-1 flex-col p-3 sm:p-4"><span className="text-xs font-bold tracking-wider text-cyan-300">{e.tag}</span><h3 className="mt-2 text-xl font-black">{e.title}</h3><p className="mt-2 flex-1 text-sm leading-6 text-slate-300">{e.desc}</p><Link to={e.href} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-black text-white hover:bg-blue-500">Conhecer vitrine <ArrowRight size={17}/></Link></div>
    </article>)}
   </div>
   <p className="mt-4 text-center text-xs text-slate-400">Exemplos de artes enviadas pelo Stream Monitor. As datas, lutas e jogos das imagens são ilustrativos e não representam a programação atual.</p>
   <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-slate-200">
    {["Artes em alta resolução","Logo e WhatsApp personalizados","Download e compartilhamento"].map(item=><span className="flex items-center gap-2" key={item}><CheckCircle2 size={17} className="text-cyan-300"/>{item}</span>)}
   </div>
   <div className="mt-7 flex flex-wrap items-center justify-center gap-3"><Link to="/vitrine-basquete" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-400/35 px-6 py-3 text-sm font-bold text-blue-200 hover:bg-blue-500/15">Conhecer Vitrine Basquete <ArrowRight size={17}/></Link><Link to="/auth" search={{tab:"signup"}} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-7 py-3 font-extrabold text-[#06182b] hover:bg-cyan-300">Cadastre-se e conheça os planos <ArrowRight size={18}/></Link></div>
  </div>
 </section>;
}
