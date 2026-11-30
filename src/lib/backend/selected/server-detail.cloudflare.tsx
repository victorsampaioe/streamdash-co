import {Link,useParams} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Activity,ArrowLeft,Clock3,Gauge,RefreshCw,ServerIcon,ShieldAlert,Wifi} from "lucide-react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {fetchNativeServerSnapshot} from "@/lib/backend/native-server-snapshot";
import {fetchDnsHistory} from "@/lib/backend/native-dns-history";
import {fetchServerMeasurements,measurementStatus} from "./servers.cloudflare";
const labels={ok:"DNS resolvendo",down:"DNS offline",paused:"Monitoramento pausado",stale:"Medição atrasada",unknown:"Sem confirmação"};
const fmt=(n:number|null|undefined)=>n==null?"—":new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(n);
export default function ServerDetail(){
 const {id}=useParams({from:"/_authenticated/app/servers/$id"});
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["cloudflare-server-snapshot",base],queryFn:()=>{if(!base)throw Error("Backend unavailable");return fetchNativeServerSnapshot(base)},staleTime:20000,retry:1});
 const s=q.isSuccess?q.data.find(x=>x.server_id===id):undefined;
 const current=useQuery({queryKey:["native-server-measurements",base],enabled:!!s,queryFn:()=>{if(!base)throw Error("Backend unavailable");return fetchServerMeasurements(base)},staleTime:20000,refetchInterval:60000,retry:1});
 const history=useQuery({queryKey:["native-dns-history",base],enabled:!!s,queryFn:()=>{if(!base)throw Error("Backend unavailable");return fetchDnsHistory(base)},staleTime:60000,refetchInterval:60000,retry:1});
 const m=current.isSuccess?current.data.find(x=>x.server_id===id):undefined,state=measurementStatus(m),h=history.isSuccess?history.data.rows.find(x=>x.server_id===id):undefined;
 return <div className="space-y-5"><Link to="/app/servers" className="inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft size={16}/>Voltar aos servidores</Link>
 {q.isPending?<p role="status">Consultando servidor...</p>:q.isError?<Card className="p-4"><p role="alert">Não foi possível consultar o servidor.</p><Button onClick={()=>void q.refetch()}>Tentar novamente</Button></Card>:!s?<p role="status">Servidor não encontrado na sua conta.</p>:<>
 <section className="relative overflow-hidden rounded-[24px] border border-blue-500/25 bg-[#08162c] p-5 text-white sm:p-8"><div className="flex items-center gap-3"><ServerIcon className="h-8 w-8 text-blue-400"/><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wider text-blue-300">Infraestrutura / Servidor</p><h1 className="text-2xl font-extrabold break-all">{s.name??"Servidor"}</h1><p className="text-sm text-slate-300 break-all">{s.host??"DNS não informado"}</p></div></div><p className="mt-4 font-semibold">{labels[state]}</p><Button className="mt-4" variant="outline" disabled={current.isFetching||history.isFetching} onClick={()=>{void current.refetch();void history.refetch()}}><RefreshCw size={16} className="mr-2"/>Atualizar dados</Button></section>
 <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[{label:"Status DNS",value:labels[state],icon:Wifi},{label:"Latência DNS",value:state==="ok"&&m?.latency_ms!=null?Math.round(m.latency_ms)+" ms":"—",icon:Gauge},{label:"Última verificação",value:fmt(m?.checked_at_ms),icon:Clock3},{label:"Falhas DNS (7 dias)",value:h?h.downs:"—",icon:ShieldAlert}].map(i=><Card key={i.label} className="rounded-2xl p-4"><i.icon className="h-5 w-5 text-primary"/><p className="mt-2 text-xs text-muted-foreground">{i.label}</p><p className="mt-1 font-bold break-words">{i.value}</p></Card>)}</div>
 <Card className="rounded-2xl p-5"><div className="flex items-center gap-2"><Activity className="text-primary h-5 w-5"/><h2 className="font-bold">Histórico de verificações DNS</h2></div>{history.isPending?<p className="mt-3 text-sm">Carregando histórico...</p>:history.isError?<p role="alert" className="mt-3 text-sm text-amber-400">Histórico indisponível.</p>:!h||!h.total?<p className="mt-3 text-sm text-muted-foreground">Sem medições atribuíveis ao alvo atual.</p>:<><div className="mt-4 grid grid-cols-3 gap-2 text-sm"><div>Total<br/><strong>{h.total}</strong></div><div>DNS OK<br/><strong className="text-emerald-400">{h.ups}</strong></div><div>Falhas<br/><strong className="text-red-400">{h.downs}</strong></div></div><div className="mt-4 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="bg-emerald-500" style={{width:(100*h.ups/h.total)+"%"}}/><span className="bg-red-500" style={{width:(100*h.downs/h.total)+"%"}}/></div><p className="mt-2 text-xs text-muted-foreground">Período de medições: {fmt(h.earliest_ms)} até {fmt(h.latest_ms)}</p></>}</Card>
 {current.isError&&<p role="alert" className="text-sm text-amber-400">Não foi possível confirmar as medições atuais.</p>}
 <p className="text-xs text-muted-foreground">DNS não comprova reprodução IPTV. Edição, credenciais, verificações manuais, HTTP e SSL ainda não estão habilitados neste ambiente de teste.</p></>}
 </div>
}
