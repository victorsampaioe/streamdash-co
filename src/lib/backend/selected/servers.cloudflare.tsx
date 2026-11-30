import {Link} from "@tanstack/react-router";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {ServerIcon,Search,RefreshCw,ChevronRight,Lock} from "lucide-react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {fetchNativeServerSnapshot} from "@/lib/backend/native-server-snapshot";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
import {backendConfig} from "@/lib/backend/mode";
type State="ok"|"down"|"paused"|"stale"|"unknown";
type Measurement={server_id:string;status:State;checked_at_ms:number|null;latency_ms:number|null};
type Filter="all"|"active"|"ok"|"down"|"warning"|"paused";
const filters:{key:Filter;label:string;dot?:string}[]=[{key:"all",label:"Todos"},{key:"active",label:"Não pausados"},{key:"ok",label:"DNS OK",dot:"bg-emerald-400"},{key:"warning",label:"Atenção",dot:"bg-amber-400"},{key:"down",label:"DNS offline",dot:"bg-rose-400"},{key:"paused",label:"Pausados",dot:"bg-slate-300"}];
const labels:Record<State,string>={ok:"DNS resolvendo",down:"DNS offline",paused:"Pausado",stale:"Medição atrasada",unknown:"Sem confirmação"};
const tones:Record<State,string>={ok:"text-emerald-400",down:"text-red-400",paused:"text-muted-foreground",stale:"text-amber-400",unknown:"text-muted-foreground"};
export async function fetchServerMeasurements(base:string){
 const d=await cloudflareApi<{ok:boolean;mode:string;scope:string;rows:Measurement[]}>(base,"/v1/monitoring-current");
 if(d.ok!==true||d.mode!=="STAGING_READ_ONLY"||!["admin","owner"].includes(d.scope)||!Array.isArray(d.rows)||d.rows.some(r=>!r||typeof r.server_id!=="string"||!Object.hasOwn(labels,r.status)||r.checked_at_ms!==null&&(!Number.isFinite(r.checked_at_ms)||r.checked_at_ms<0||r.checked_at_ms>8640000000000000)||r.latency_ms!==null&&(!Number.isFinite(r.latency_ms)||r.latency_ms<0)))throw Error("Medições indisponíveis");
 return d.rows;
}
export function measurementStatus(m:Measurement|undefined):State{return !m?"unknown":m.status==="paused"?"paused":m.checked_at_ms===null?"unknown":m.checked_at_ms<Date.now()-15*60000||m.checked_at_ms>Date.now()?"stale":m.status;}
function time(m:Measurement|undefined){return !m||m.checked_at_ms===null?"—":new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(m.checked_at_ms)}
export default function ServersList(){
 if(backendConfig.mode!=="cloudflare"||!backendConfig.apiBase)throw Error("Native backend unavailable");
 return <NativeServersList apiBase={backendConfig.apiBase}/>;
}
function NativeServersList({apiBase}:{apiBase:string}){
 const [q,setQ]=useState(""),[filter,setFilter]=useState<Filter>("all"),[limit,setLimit]=useState(40);
 const inventory=useQuery({queryKey:["cloudflare-server-snapshot",apiBase],queryFn:()=>fetchNativeServerSnapshot(apiBase),staleTime:20000,refetchInterval:60000,refetchIntervalInBackground:false,retry:1});
 const measurements=useQuery({queryKey:["native-server-measurements",apiBase],queryFn:()=>fetchServerMeasurements(apiBase),staleTime:20000,refetchInterval:60000,refetchIntervalInBackground:false,retry:1});
 const map=new Map((measurements.isSuccess?measurements.data:[]).map(m=>[m.server_id,m]));
 const search=q.trim().toLocaleLowerCase("pt-BR");
 const rows=(inventory.isSuccess?inventory.data:[]).filter(s=>[s.name,s.host].some(x=>(x??"").toLocaleLowerCase("pt-BR").includes(search))).map(s=>{const m=map.get(s.server_id);return {...s,m,status:measurementStatus(m)}});
 const matches=(s:typeof rows[number],f:Filter)=>f==="all"||f==="active"&&!!s.m&&s.status!=="paused"||f==="warning"&&["unknown","stale"].includes(s.status)||s.status===f;
 const filtered=rows.filter(s=>matches(s,filter)),visible=filtered.slice(0,limit);
 const searchBox=<div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-sky-300/80"/><Input type="search" value={q} onChange={e=>{setQ(e.target.value);setLimit(40)}} placeholder="Buscar servidores..." aria-label="Buscar servidores" className="h-12 w-full rounded-xl border-sky-400/25 bg-card/70 pl-11 text-base shadow-sm"/></div>;
 function status(s:typeof rows[number]){return <span className={"text-xs font-semibold "+tones[s.status]}>{labels[s.status]}</span>}
 function latency(s:typeof rows[number]){return s.status==="ok"&&s.m?.latency_ms!=null?Math.round(s.m.latency_ms)+" ms":"—"}
 return <div className="space-y-4 pb-4 md:space-y-6">
 <div data-section="Infraestrutura" className="sm-workspace-header sm-section-hero flex flex-wrap items-center justify-between gap-4"><div className="flex min-w-0 items-center gap-4"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><ServerIcon className="h-7 w-7"/></div><div className="min-w-0"><p className="mb-1 text-[11px] font-bold uppercase tracking-[.16em] text-primary">Infraestrutura / Inventário</p><h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Meus servidores</h1><p className="text-sm text-muted-foreground">Hosts, disponibilidade DNS e latência.</p></div></div><div className="flex w-full flex-wrap gap-2 sm:w-auto">{searchBox}<Button variant="outline" disabled={inventory.isFetching||measurements.isFetching} onClick={()=>{void inventory.refetch();void measurements.refetch()}}><RefreshCw className="mr-1 h-4 w-4"/>Atualizar</Button></div></div>
 <div role="group" aria-label="Filtrar servidores" className="grid grid-cols-2 gap-2 rounded-2xl border border-sky-500/20 bg-card/60 p-3 min-[370px]:grid-cols-3 md:flex md:flex-wrap">{filters.map(f=><button type="button" key={f.key} aria-pressed={filter===f.key} onClick={()=>{setFilter(f.key);setLimit(40)}} className={"flex h-11 min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 text-[11px] font-semibold sm:px-3 sm:text-sm md:h-10 "+(filter===f.key?"border-blue-400/70 bg-gradient-to-br from-sky-500 to-blue-600 text-white":"border-sky-400/20 bg-background/60 text-foreground hover:border-sky-400/50")}><span className="flex min-w-0 items-center gap-1.5">{f.dot&&<span className={"h-2.5 w-2.5 shrink-0 rounded-full "+f.dot}/>}<span>{f.label}</span></span><span className="tabular-nums opacity-80">{inventory.isSuccess&&(f.key==="all"||measurements.isSuccess)?rows.filter(s=>matches(s,f.key)).length:"—"}</span></button>)}</div>
 <p className="flex items-center gap-2 text-xs text-muted-foreground"><Lock size={14}/>Ambiente de testes: cadastro, edição e remoção ainda bloqueados. DNS não comprova reprodução IPTV. Atualização a cada minuto.</p>
 {measurements.isError&&<p role="alert" className="text-sm text-amber-400">Não foi possível confirmar as medições DNS. Nenhum estado antigo será exibido como atual.</p>}
 {inventory.isPending?<p role="status">Carregando servidores...</p>:inventory.isError?<Card className="p-4"><p role="alert">Não foi possível consultar a lista.</p><Button onClick={()=>void inventory.refetch()}>Tentar novamente</Button></Card>:<>
 <div className="space-y-2 md:hidden">{visible.map(s=><Link key={s.server_id} to="/app/servers/$id" params={{id:s.server_id}} className="block"><Card className="rounded-2xl border-sky-400/20 p-4"><div className="flex items-center gap-3"><ServerIcon className="h-5 w-5 shrink-0 text-primary"/><div className="min-w-0 flex-1"><h2 className="font-bold break-all">{s.name??"Servidor"}</h2><p className="text-xs text-muted-foreground break-all">{s.host??"DNS não informado"}</p></div><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/></div><div className="mt-3 flex flex-wrap justify-between gap-2">{status(s)}<span className="text-xs tabular-nums">{latency(s)}</span></div><p className="mt-1 text-[11px] text-muted-foreground">Última verificação DNS: {time(s.m)}</p></Card></Link>)}</div>
 <Card className="hidden overflow-hidden rounded-2xl border-border/70 md:block"><div className="overflow-x-auto"><table className="w-full text-sm min-w-[640px]"><thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground"><tr>{["Nome","Status DNS","Latência DNS","Última verificação","Detalhes"].map(x=><th key={x} className="p-3 text-left font-medium">{x}</th>)}</tr></thead><tbody>{visible.map(s=><tr key={s.server_id} className="border-t border-border/60 hover:bg-primary/5"><td className="p-3"><Link to="/app/servers/$id" params={{id:s.server_id}} className="font-medium hover:text-primary">{s.name??"Servidor"}</Link><p className="text-xs text-muted-foreground break-all">{s.host??"—"}</p></td><td className="p-3">{status(s)}</td><td className="p-3 font-mono text-xs">{latency(s)}</td><td className="p-3 text-xs">{time(s.m)}</td><td className="p-3"><Link to="/app/servers/$id" params={{id:s.server_id}} className="text-primary">Ver detalhes</Link></td></tr>)}</tbody></table></div></Card>
 {!filtered.length&&<Card className="p-8 text-center text-muted-foreground">Nenhum servidor neste filtro.</Card>}
 {limit<filtered.length&&<div className="flex flex-col items-center gap-2"><p className="text-xs text-muted-foreground">Exibindo {visible.length} de {filtered.length} servidores</p><Button variant="outline" onClick={()=>setLimit(n=>n+40)}>Carregar mais servidores</Button></div>}
 </>}
 </div>
}
