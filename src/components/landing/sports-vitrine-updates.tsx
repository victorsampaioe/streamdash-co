import {useState} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowRight,CheckCircle2,Sparkles} from "lucide-react";

const assets="https://streammonitor-football-broadcast.victorsampaio133.workers.dev/showcase/";
const sample=[
 ["Brasil","EUA","CazéTV","20:10","Eliminatórias · Copa do Mundo"],
 ["New York Knicks","Miami Heat","Prime Video · NBA League Pass","21:00","NBA"],
 ["Detroit Pistons","Milwaukee Bucks","NBA League Pass","21:30","NBA"],
] as const;

function SportsExample({ufc=false}:{ufc?:boolean}){
 return <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#071426] text-white" style={{containerType:"inline-size"}}>
  <img src={assets+(ufc?"ufc":"basketball")+"-20261127.png"} alt={ufc?"Modelo Octógono: fundo esportivo vermelho e preto":"Modelo Arena: fundo azul e laranja com quadra de basquete"} width={1536} height={1536} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain"/>
  <span className="absolute left-[37%] top-[29%] w-[38%] text-center font-black uppercase text-[#151515]" style={{top:ufc?"33.4%":"29.5%",fontSize:"1.65cqw"}}>Sexta, 27 de novembro</span>
  {ufc?<p className="absolute inset-x-[10%] top-[54%] text-center font-black tracking-wide" style={{fontSize:"4cqw",textShadow:"0 2px 5px #000"}}>SEM EVENTOS HOJE</p>:
  <div className="absolute inset-x-[4%] top-[37.5%] flex flex-col gap-[1.2cqw]">
   {sample.map(([home,away,channel,time,league])=><div key={home} className="relative rounded-[2cqw] border border-orange-400 bg-[#101822] shadow-[0_0_8px_#f9731655]" style={{height:"13.3cqw"}}>
    <div className="absolute inset-x-[25%] -top-[.8cqw] rounded-full border border-orange-400 bg-[#101822] py-[.2cqw] text-center font-bold" style={{fontSize:"1.35cqw"}}>{league}</div>
    <div className="flex h-[9.6cqw] items-center justify-between gap-1 px-[3cqw] pt-[1.1cqw] font-extrabold uppercase" style={{fontSize:"2.25cqw"}}><span className="w-[44%]">{home}</span><span className="text-orange-400">×</span><span className="w-[44%] text-right">{away}</span></div>
    <div className="mx-[2cqw] flex overflow-hidden rounded-full bg-[#253244] text-center font-bold" style={{fontSize:"1.6cqw"}}><span className="flex-1">{channel}</span><span className="w-[23%] bg-orange-500">{time}</span></div>
   </div>)}
  </div>}
  <div className="absolute bottom-[2.6%] left-[4%] rounded-full border border-emerald-400/80 bg-[#052e24] px-[2cqw] py-[.7cqw] font-bold" style={{fontSize:"1.65cqw"}}>WhatsApp da sua revenda</div>
  <div className="absolute bottom-[2.6%] right-[4%] rounded-md bg-black/55 px-[1cqw] py-[.6cqw] font-extrabold" style={{fontSize:"1.65cqw"}}>SUA LOGO</div>
 </div>;
}
function FootballExample(){
 const [failed,setFailed]=useState(false);
 return <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl bg-[#071426] text-white">{failed?<div className="p-6 text-center"><p className="text-5xl">⚽</p><p className="mt-3 text-lg font-black">Arena Premium</p><p className="mt-2 text-xs text-slate-300">Oito jogos por arte · escudos e canais em destaque</p></div>:<img src={assets+"football-home"} alt="Exemplo da Vitrine Futebol Arena Premium" width={1403} height={1536} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain" onError={()=>setFailed(true)}/>}</div>;
}
export function SportsVitrineUpdates(){
 return <section id="novidades-basquete-ufc" aria-labelledby="novidades-esportes-titulo" className="relative overflow-hidden border-y border-blue-400/20 bg-gradient-to-b from-[#050e20] via-[#0b1c34] to-[#061124] py-12 text-white sm:py-20">
  <div className="mx-auto max-w-7xl px-4 sm:px-6">
   <div className="mx-auto mb-9 max-w-3xl text-center">
    <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"><Sparkles size={15}/> Novidades · 28 de novembro</div>
    <h2 id="novidades-esportes-titulo" className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">A sua vitrine esportiva ficou <span className="text-cyan-300">ainda mais completa.</span></h2>
    <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-lg">Conheça as vitrines de Futebol, Basquete e UFC. Crie artes profissionais com a sua identidade visual e compartilhe a programação com seus clientes.</p>
   </div>
   <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
    <article className="overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#101a2b] p-3 shadow-xl sm:p-5">
     <FootballExample/>
     <div className="p-3 sm:p-4">
      <h3 className="text-2xl font-black text-white">⚽ Vitrine Futebol</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">Arena Premium, Roxa e Vermelha: oito jogos, escudos, campeonatos, horários e canais em destaque.</p>
      <Link to="/vitrine-futebol" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-black text-white transition hover:bg-blue-500">Conhecer Vitrine Futebol <ArrowRight size={17}/></Link>
     </div>
    </article>
    <article className="overflow-hidden rounded-3xl border border-orange-400/30 bg-[#101a2b] p-3 shadow-xl sm:p-5">
     <SportsExample/>
     <div className="p-3 sm:p-4">
      <h3 className="text-2xl font-black text-white">🏀 Vitrine Basquete</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">Modelo Arena: principais confrontos, escudos, horários e canais quando confirmados.</p>
      <Link to="/vitrine-basquete" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-black text-white transition hover:bg-orange-400">Conhecer Vitrine Basquete <ArrowRight size={17}/></Link>
     </div>
    </article>
    <article className="overflow-hidden rounded-3xl border border-red-400/30 bg-[#1a1421] p-3 shadow-xl sm:p-5">
     <SportsExample ufc/>
     <div className="p-3 sm:p-4">
      <h3 className="text-2xl font-black text-white">🥊 Vitrine UFC</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">Modelo Octógono: eventos e lutas, horários e transmissões quando disponíveis.</p>
      <Link to="/vitrine-ufc" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-black text-white transition hover:bg-red-500">Conhecer Vitrine UFC <ArrowRight size={17}/></Link>
     </div>
    </article>
   </div>
   <p className="mt-3 text-center text-xs text-slate-400">Exemplos ilustrativos, não representam a programação atual.</p>
   <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-slate-200">
    {["PNG em alta resolução","Logo e WhatsApp personalizados","Download e envio ao Telegram"].map(item=><span className="flex items-center gap-2" key={item}><CheckCircle2 size={17} className="text-cyan-300"/>{item}</span>)}
   </div>
   <div className="mt-7 text-center"><p className="mb-3 text-sm text-slate-300">Ferramentas disponíveis para assinantes do Stream Monitor.</p><Link to="/auth" search={{tab:"signup"}} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-7 py-3 font-extrabold text-[#06182b] hover:bg-cyan-300">Cadastre-se e conheça os planos <ArrowRight size={18}/></Link></div>
  </div>
 </section>;
}
