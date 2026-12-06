import { ArrowRight, Bell, CheckCircle2, Clock3, MessageCircle, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";

const alertPhoto="/assets/dns-case-2026-12-05-alert.jpg";
const customerPhoto="/assets/dns-case-2026-12-05-customers.jpg";

export function DnsCustomerAlertCase(){
 return (
  <section id="caso-real-monitoramento-dns" aria-labelledby="caso-dns-title" className="relative overflow-hidden border-b border-blue-400/20 bg-[#071427] py-16 text-white sm:py-24">
   <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-0 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl"/>
   <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
    <div className="mx-auto max-w-4xl text-center">
     <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-xs font-extrabold uppercase tracking-widest text-emerald-200"><CheckCircle2 size={15}/> Caso real · 05/12/2026</span>
     <h2 id="caso-dns-title" className="mt-5 text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">O Stream Monitor avisou <span className="text-cyan-300">antes dos clientes.</span></h2>
     <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-slate-300 sm:text-lg">Veja um caso real do monitoramento DNS: uma falha de resolução confirmada foi comunicada automaticamente pelo Telegram às 07:03:08. Os chamados de clientes no WhatsApp apareceram às 07:36 e 07:40.</p>
    </div>
    <div className="my-8 grid gap-3 sm:grid-cols-3">
     {[
      {time:"07:03:08",label:"Alerta automático",detail:"Falha de resolução DNS confirmada",icon:Bell},
      {time:"07:36",label:"Primeiro chamado exibido",detail:"Cerca de 33 min depois",icon:MessageCircle},
      {time:"07:40",label:"Segundo chamado exibido",detail:"Cerca de 37 min depois",icon:MessageCircle},
     ].map(({time,label,detail,icon:Icon})=><div key={time} className="rounded-2xl border border-blue-400/25 bg-[#0c2037] p-5"><Icon className="mb-3 h-5 w-5 text-cyan-300"/><p className="text-3xl font-black tabular-nums sm:text-4xl">{time}</p><p className="mt-2 text-sm font-bold">{label}</p><p className="mt-1 text-xs text-slate-300">{detail}</p></div>)}
    </div>
    <div className="grid items-start gap-5 lg:grid-cols-2">
     <figure className="rounded-3xl border border-blue-400/30 bg-[#0a1b34] p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-3"><Bell className="h-5 w-5 shrink-0 text-cyan-300"/><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-200">01 · Telegram</p><h3 className="text-lg font-extrabold">Aviso automático de DNS</h3></div></div>
      <a href={alertPhoto} target="_blank" rel="noopener noreferrer" aria-label="Ampliar captura real do alerta DNS"><img src={alertPhoto} width={900} height={1319} alt="Alerta Stream Monitor de DNS sem resolução, servidor Uniplay, às 07:03:08 de 5 de dezembro de 2026. Domínio ocultado." loading="lazy" decoding="async" className="mx-auto max-h-[580px] w-auto max-w-full rounded-xl border border-white/10 object-contain"/></a>
      <figcaption className="mt-3 text-xs leading-5 text-slate-300">Print real do alerta, com o endereço DNS ocultado. Clique para ampliar.</figcaption>
     </figure>
     <div className="space-y-5">
      <figure className="rounded-3xl border border-blue-400/30 bg-[#0a1b34] p-4 sm:p-6">
       <div className="mb-4 flex items-center gap-3"><MessageCircle className="h-5 w-5 shrink-0 text-emerald-300"/><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-200">02 · WhatsApp</p><h3 className="text-lg font-extrabold">Chamados recebidos depois</h3></div></div>
       <a href={customerPhoto} target="_blank" rel="noopener noreferrer" aria-label="Ampliar captura real dos chamados anonimizados"><img src={customerPhoto} width={1000} height={436} alt="Dois chamados de clientes às 07:36 e 07:40 relatando dificuldades para assistir, com nomes e fotos de perfil ocultados." loading="lazy" decoding="async" className="h-auto w-full rounded-xl border border-white/10"/></a>
       <figcaption className="mt-3 text-xs leading-5 text-slate-300">Print real das mensagens, com identidade dos clientes preservada. Clique para ampliar.</figcaption>
      </figure>
      <div className="rounded-3xl border border-cyan-400/30 bg-cyan-400/[.06] p-6 sm:p-8">
       <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-cyan-200"><Clock3 size={17}/> Tempo para agir</div>
       <p className="mt-3 text-4xl font-black text-cyan-300 sm:text-5xl">~33 minutos</p>
       <p className="mt-2 text-base font-bold">Entre o alerta e o primeiro chamado exibido.</p>
       <p className="mt-3 text-sm leading-7 text-slate-300">Receber uma notificação de DNS permite ao revendedor investigar o problema e orientar os clientes com antecedência.</p>
       <Link to="/auth" search={{tab:"signup"}} className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-extrabold text-white hover:bg-blue-400">Conhecer o Stream Monitor <ArrowRight size={17}/></Link>
      </div>
     </div>
    </div>
    <div className="mt-6 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[.03] p-4 text-xs leading-6 text-slate-300"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300"/><p>Horários exibidos nos prints fornecidos. Trata-se de um caso individual, não de uma garantia de antecipação. A falha de DNS não comprova isoladamente que o servidor de vídeo esteja indisponível.</p></div>
   </div>
  </section>
 );
}
