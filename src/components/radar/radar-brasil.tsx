import {RadarBrasilMap,type ReferencePingRow} from "./radar-brasil-map";
import {useQuery} from "@tanstack/react-query";
import {Activity, Globe2, RefreshCw, Radar, ShieldCheck} from "lucide-react";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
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
 const regional=useQuery({queryKey:["radar-br-reference-ping-v1"],queryFn:async()=>{const r=await fetch("https://streammonitor-radar-br-probes.victorsampaio133.workers.dev/snapshot",{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("Sondas indisponíveis");const d=await r.json() as {ok:boolean;target:string;kind:string;asOf:string|null;rows:ReferencePingRow[];collectorStatus:string};if(!d.ok||d.kind!=="reference_ping"||d.target!=="streammonitor.site"||!Array.isArray(d.rows)||d.rows.length>10)throw Error("Resposta inválida");return d;},staleTime:60000,refetchInterval:60000,retry:false});
 const regionalData=regional.data?.asOf&&Date.now()-Date.parse(regional.data.asOf)<=900000&&Date.parse(regional.data.asOf)<=Date.now()+10000?regional.data:null;
 const rows=regionalData?.rows??[];
 return <section className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-5 text-slate-100 space-y-5">
 <header className="flex flex-wrap items-start justify-between gap-3">
 <div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-sky-300"><Radar size={17}/> Inteligência coletiva · Beta</p><h2 className="mt-2 text-2xl font-bold">Radar Brasil</h2><p className="mt-1 text-sm text-slate-400">Visão agregada dos alvos monitorados. Atualização a cada minuto enquanto o painel estiver aberto.</p></div>
 <button type="button" disabled={q.isFetching} onClick={()=>{void q.refetch();void regional.refetch();}} className="flex items-center gap-2 rounded-lg border border-sky-500/30 px-3 py-2 text-sm text-sky-200 disabled:opacity-50"><RefreshCw size={15} className={q.isFetching?"animate-spin":""}/>Atualizar</button>
 </header>
 {q.isLoading&&<p role="status" className="text-sm">Consultando medições reais…</p>}
 {q.isError&&<p role="alert" className="text-sm text-amber-300">{q.error instanceof CloudflareApiError&&q.error.status===403?"Disponível para assinantes ativos e revendedores com créditos.":"Dados coletivos temporariamente indisponíveis. Nenhum estado pode ser confirmado."}</p>}
 {fresh&&<>
 <p className="text-xs text-slate-400">Janela: últimos 5 minutos · Consulta: {new Date(fresh.asOf).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})}</p>
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
 {([["DNS monitoradas (únicas)",dns?.total],["Disponibilidade DNS",dns?.availability==null?null:dns.availability.toLocaleString("pt-BR")+"%"],["Falhas DNS observadas",dns?.down],["Pontos de teste HTTP",fresh.probes.length]] as const).map(([label,value])=><div key={label} className="rounded-xl border border-cyan-500/25 bg-gradient-to-br from-[#102b43] to-[#0b1728] p-4 shadow-[0_0_16px_rgba(34,211,238,0.06)]"><p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value??"—"}</p></div>)}
 </div>
 {!dns&&<p className="text-sm text-amber-300">Amostra insuficiente para divulgar indicadores coletivos.</p>}
 <h3 className="flex items-center gap-2 font-semibold"><Globe2 size={18}/> Pontos de teste HTTP</h3>
 {fresh.probes.length===0?<p className="text-sm text-slate-400">Sem amostra recente suficiente nos pontos de teste.</p>:<div className="grid gap-3 sm:grid-cols-2">{fresh.probes.map(r=><article key={r.code} className="rounded-xl border border-slate-700 p-3"><div className="flex justify-between"><strong>{r.code}</strong><span className="text-sky-300">{r.total} alvos</span></div><p className="mt-2 text-sm text-slate-300">{r.healthy} normais · {r.down} falhas · {r.degraded} degradados · {r.unknown} inconclusivos</p></article>)}</div>}
 </>}
 <RadarBrasilMap rows={rows}/>
 <section className="rounded-xl border border-sky-500/25 bg-slate-900/60 p-4 space-y-3"><h3 className="flex items-center gap-2 font-semibold text-sky-200"><Activity size={18}/> Principais operadoras e redes</h3><p className="text-xs text-slate-400">Amostras recentes de ping ao Stream Monitor. Não representam toda a operadora. V.tal é exibida separadamente da Oi.</p><div className="grid gap-2 sm:grid-cols-2">{featuredNetworks.map(n=>{const sample=rows.filter(r=>n.asns.includes(r.asn)&&r.validTests>0);const count=sample.reduce((s,r)=>s+r.validTests,0);const label=!count?"Sem medições":sample.every(r=>r.answered===0)?"Sem resposta ao ping":sample.some(r=>r.lossPct!==0)?"Perda observada":"Ping sem perda";const color=!count?"text-slate-400":sample.every(r=>r.answered===0)?"text-red-300":sample.some(r=>r.lossPct!==0)?"text-amber-300":"text-emerald-300";return <article key={n.label} className="rounded-lg border border-slate-700 p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{n.label}</strong><span className={"text-xs "+color}>{label}</span></div><p className="mt-1 text-xs text-slate-400">{count?sample.map(r=>`${r.city} · ${r.latencyMs===null?"—":r.latencyMs+" ms"} · ${r.lossPct===null?"—":r.lossPct+"% perda"}`).join(" | "):"Nenhuma amostra recente identificada"}</p></article>})}</div></section>
 <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4"><h3 className="flex items-center gap-2 font-semibold text-amber-200"><Activity size={18}/> Redes e cidades brasileiras</h3><p className="mt-1 text-sm text-slate-300">Sondas externas Globalping · Ping de referência a streammonitor.site a cada 5 minutos. Não representa a operadora inteira ou o funcionamento de canais.</p>{regional.isError?<p className="mt-3 text-xs text-amber-300">Coleta temporariamente indisponível.</p>:!rows.length?<p className="mt-3 text-xs text-slate-400">Aguardando primeira amostra válida ou renovação das medições.</p>:<><p className="mt-3 text-xs text-slate-400">Última amostra: {new Date(regionalData!.asOf!).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})}</p><div className="mt-3 space-y-2">{rows.map(r=><article key={`${r.region}-${r.city}-${r.asn}`} className="rounded-lg border border-slate-700 p-3"><div className="font-semibold text-slate-100">{r.network} · AS{r.asn}</div><p className="text-xs text-slate-400">{r.city} · {r.region} · {r.tests} teste(s)</p><p className="mt-1 text-sm text-slate-200">Latência: {r.latencyMs===null?"—":r.latencyMs+" ms"} · Perda: {r.lossPct===null?"—":r.lossPct+"%"}</p></article>)}</div></>}</div>
 <p className="flex items-start gap-2 text-xs text-slate-400"><ShieldCheck size={16} className="shrink-0"/> Nenhuma DNS privada, identidade ou credencial de outro revendedor é exibida. Grupos com menos de 10 alvos são ocultados.</p>
 </section>;
}
