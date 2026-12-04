import {RadarBrasilMap,type ReferencePingRow} from "./radar-brasil-map";
import {useQuery} from "@tanstack/react-query";
import {RefreshCw, Radar, ShieldCheck, Layers, BarChart3, AlertTriangle, Network, BrainCircuit} from "lucide-react";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
type Summary={total:number;healthy:number;down:number;degraded:number;unknown:number;availability:number|null};
type Snapshot={ok:true;asOf:string;windowMinutes:5;dns:Summary|null;probes:(Summary&{code:string})[];ispCoverage:"unavailable";diagnosis:"observations_only"};
function valid(s:Summary|null):boolean{
 return s===null||(!!s&&[s.total,s.healthy,s.down,s.degraded,s.unknown].every(v=>Number.isSafeInteger(v)&&v>=0)&&s.total>=10&&s.healthy+s.down+s.degraded+s.unknown===s.total&&(s.availability===null||(Number.isFinite(s.availability)&&s.availability>=0&&s.availability<=100)));
}
const featuredNetworks=[
 {label:"Claro",asns:[28573]},
 {label:"Vivo (Telefônica)",asns:[18881,27699,26599]},
 {label:"TIM",asns:[26615]},
 {label:"Brisanet",asns:[] as number[]},
 {label:"Oi",asns:[] as number[]},
 {label:"V.tal",asns:[8167,7738]},
 {label:"Algar Telecom",asns:[53006]}
];
export function RadarBrasil({fetchSnapshot}:{fetchSnapshot?:()=>Promise<unknown>}={}){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["radar-brasil-aggregate-v1",fetchSnapshot?"production":base],queryFn:async()=>{
 if(!base&&!fetchSnapshot)throw Error("Backend indisponível");
 const d=(fetchSnapshot?await fetchSnapshot():await cloudflareApi<Snapshot>(base!,"/v1/radar/brasil")) as Snapshot;
 if(d.ok!==true||d.windowMinutes!==5||d.ispCoverage!=="unavailable"||d.diagnosis!=="observations_only"||!Number.isFinite(Date.parse(d.asOf))||!valid(d.dns)||!Array.isArray(d.probes)||d.probes.length>32||d.probes.some(r=>!r||typeof r.code!=="string"||!valid(r)))throw Error("Resposta inválida");
 return d;
 },staleTime:60000,refetchInterval:60000,retry:false,refetchOnWindowFocus:false});
 const data=q.isSuccess?q.data:null;
 const fresh=data&&Date.now()-Date.parse(data.asOf)<=120000&&Date.parse(data.asOf)<=Date.now()+10000?data:null;
 const dns=fresh?.dns;
 const regional=useQuery({queryKey:["radar-br-reference-ping-v1"],queryFn:async()=>{const r=await fetch("https://streammonitor-radar-br-probes.victorsampaio133.workers.dev/snapshot",{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("Sondas indisponíveis");const d=await r.json() as {ok:boolean;target:string;kind:string;asOf:string|null;rows:ReferencePingRow[];collectorStatus:string;lastSuccessfulAt?:string|null;lastSuccessfulRows?:ReferencePingRow[]};if(!d.ok||d.kind!=="reference_ping"||d.target!=="streammonitor.site"||!Array.isArray(d.rows)||d.rows.length>10)throw Error("Resposta inválida");return d;},staleTime:60000,refetchInterval:60000,retry:false});
 const regionalData=regional.data?.asOf&&Date.now()-Date.parse(regional.data.asOf)<=900000&&Date.parse(regional.data.asOf)<=Date.now()+10000?regional.data:null;
 const rows=regionalData?.rows??[];
 const historical=regional.data?.lastSuccessfulRows??[];
 const previousTime=regional.data?.lastSuccessfulAt;
 const measured=rows.filter(r=>r.validTests>0);
 const loss=measured.filter(r=>r.lossPct!==null&&r.lossPct>0);
 const networkCount=new Set(measured.map(r=>r.asn)).size;
 const tiles=[{label:"DNS monitoradas",value:dns?.total??"—",Icon:Layers,color:"text-white"},{label:"Disponibilidade DNS",value:dns?.availability==null?"—":dns.availability.toLocaleString("pt-BR")+"%",Icon:BarChart3,color:"text-emerald-400"},{label:"Redes com perda observada",value:regionalData?new Set(loss.map(r=>r.asn)).size:"—",Icon:AlertTriangle,color:"text-yellow-400"},{label:"Redes analisadas",value:regionalData?networkCount:"—",Icon:Network,color:"text-cyan-300"}];
 const panel="rounded-2xl border border-cyan-400/55 bg-gradient-to-br from-[#0a2a42] via-[#071a2d] to-[#04101e] shadow-[inset_0_0_18px_#00bfff18,0_0_18px_#00bfff20]";
 return <section className="relative isolate overflow-hidden rounded-3xl border border-cyan-500/40 bg-[#030e1c] p-3 text-white sm:p-6">
 <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-52 bg-[radial-gradient(ellipse_at_top,#07577855,transparent_70%)]"/>
 <header className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Radar className="h-11 w-11 shrink-0 text-cyan-300 drop-shadow-[0_0_9px_#00c8ff]" strokeWidth={2}/><div className="border-l border-cyan-500/40 pl-3"><h2 className="text-2xl font-black tracking-tight sm:text-4xl">RADAR <span className="text-cyan-300">BRASIL</span></h2><p className="text-xs text-slate-300 sm:text-sm">Central de inteligência de streaming</p></div></div><div className="flex items-center gap-2"><span className="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">Monitoramento beta</span><button type="button" aria-label="Atualizar Radar" disabled={q.isFetching||regional.isFetching} onClick={()=>{void q.refetch();void regional.refetch();}} className="rounded-lg border border-cyan-400/35 p-2 text-cyan-200"><RefreshCw size={16} className={q.isFetching||regional.isFetching?"animate-spin":""}/></button></div></header>
 <div className="grid grid-cols-2 gap-2 sm:gap-4">{tiles.map(({label,value,Icon,color})=><div key={label} className={panel+" flex min-w-0 items-center gap-2 p-3 sm:gap-4 sm:p-5"}><Icon className={"h-6 w-6 shrink-0 sm:h-9 sm:w-9 "+(label.includes("perda")?"text-yellow-400":"text-cyan-300")}/><div className="min-w-0 border-l border-cyan-500/30 pl-2 sm:pl-4"><p className="text-[11px] leading-snug text-slate-300 sm:text-sm">{label}</p><p className={"mt-1 text-2xl font-black leading-none tabular-nums sm:text-4xl "+color}>{value}</p></div></div>)}</div>
 <p className="my-3 text-[11px] text-slate-400">DNS: últimos 5 minutos · Sondas: {regionalData?.asOf?new Date(regionalData.asOf).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}):"sem coleta recente"}</p>
 {q.isError&&<p role="alert" className="mb-3 text-xs text-amber-300">Indicadores DNS indisponíveis nesta consulta.</p>}
 {!regionalData&&<div role="status" className="mb-3 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">{regional.isError?"Não foi possível consultar o coletor.":"Coleta atrasada ou aguardando sondas."} {previousTime&&"Última medição válida: "+new Date(previousTime).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})+". Resultados antigos não indicam o estado atual."}</div>}
 <RadarBrasilMap rows={rows}/>
 <h3 className="mb-3 mt-6 text-lg font-bold">Monitoramento de operadoras</h3>
 <div className="grid items-start gap-3 lg:grid-cols-[1.2fr_1fr]"><div className="space-y-2">{featuredNetworks.map(n=>{const sample=measured.filter(r=>n.asns.includes(r.asn));const count=sample.reduce((s,r)=>s+r.validTests,0);const label=!count?"Sem medições":sample.every(r=>r.answered===0)?"Sem resposta":sample.some(r=>r.lossPct!==0)?"Perda observada":"Ping sem perda";const color=!count?"text-slate-400":sample.every(r=>r.answered===0)?"text-red-400":sample.some(r=>r.lossPct!==0)?"text-yellow-400":"text-emerald-400";return <article key={n.label} className="rounded-xl border border-cyan-500/30 bg-[#0b2134] px-3 py-2"><div className="flex items-center justify-between gap-2"><strong className="border-l-[3px] border-cyan-400 pl-2 text-sm">{n.label}</strong><span className={"flex items-center gap-1.5 text-xs font-semibold "+color}><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-current shadow-[0_0_8px_currentColor]"/>{label}</span></div>{count>0&&<p className="mt-1 pl-3 text-[10px] text-slate-400">{sample.map(r=>r.city+" · "+(r.latencyMs===null?"—":r.latencyMs+" ms")+" · "+(r.lossPct===null?"—":r.lossPct+"% perda")).join(" | ")}</p>}</article>})}</div>
 <aside className={panel+" p-4"}><h3 className="flex items-center gap-3 border-b border-cyan-500/30 pb-3 text-lg font-bold"><BrainCircuit className="h-9 w-9 text-cyan-300"/><span>Diagnóstico inteligente</span></h3><p className="mt-3 text-sm leading-relaxed text-slate-200">{!measured.length?"Aguardando medições recentes para avaliar a conectividade.":loss.length?("Perda de pacotes observada em "+[...new Set(loss.map(r=>r.region))].join(", ")+". As amostras precisam de confirmação para indicar instabilidade persistente."):"Os pontos de teste recentes responderam sem perda de pacotes."}</p><p className="mt-3 text-xs leading-relaxed text-slate-400">Ping ao domínio streammonitor.site. Não confirma queda de toda a operadora nem reprodução de canais.</p></aside></div>
 {!regionalData&&previousTime&&historical.length>0&&<details className="mt-4 rounded-xl border border-slate-600 p-3"><summary className="cursor-pointer text-sm text-slate-300">Última coleta válida (histórico, não atual)</summary><p className="mt-2 text-xs text-slate-400">{new Date(previousTime).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})}</p>{historical.map(r=><p key={r.city+"-"+r.asn} className="mt-1 text-xs text-slate-400">{r.network} · {r.city} · {r.latencyMs??"—"} ms · {r.lossPct??"—"}% perda</p>)}</details>}
 <details className="mt-4 rounded-xl border border-cyan-500/20 p-3"><summary className="cursor-pointer text-sm font-semibold text-cyan-200">Detalhes das sondas e pontos HTTP</summary><div className="mt-3 space-y-2">{rows.map(r=><p key={r.city+"-"+r.asn} className="text-xs text-slate-300">{r.network} · AS{r.asn} · {r.city} · {r.latencyMs??"—"} ms · {r.lossPct??"—"}% perda</p>)}{fresh?.probes.map(r=><p key={r.code} className="text-xs text-slate-300">{r.code}: {r.healthy} normais · {r.down} falhas · {r.unknown} inconclusivos</p>)}</div></details>
 <p className="mt-4 flex gap-2 text-[11px] text-slate-400"><ShieldCheck size={16} className="shrink-0"/> Sem exposição de DNS privadas. V.tal não representa automaticamente Oi. Sem dados não significa falha.</p>
 </section>;
}
