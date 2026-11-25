import {useQuery} from "@tanstack/react-query";
import {useState} from "react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Link} from "@tanstack/react-router";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
const labels={ok:"DNS respondendo",down:"DNS sem resposta",stale:"Medição atrasada",unknown:"Não verificado",paused:"Pausado"} as const;
type Status=keyof typeof labels;
type Row={server_id:string;name:string|null;status:Status;checked_at_ms:number|null;latency_ms:number|null};
const fmt=(n:number|null)=>n===null?"Não verificado":new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(n);
export default function OperationsCenter(){
 const base=backendConfig.apiBase;
 const [filter,setFilter]=useState<Status|"all">("all"),[search,setSearch]=useState("");
 const q=useQuery({queryKey:["native-current-monitoring",base],queryFn:async()=>{
  if(!base)throw Error("Backend unavailable");
  const a=await cloudflareApi<{ok:boolean;mode:string;scope:string;synced_at:string;rows:Row[]}>(base,"/v1/monitoring-current");
  if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||!["admin","owner"].includes(a.scope)||typeof a.synced_at!=="string"||!Array.isArray(a.rows)||a.rows.length>1000||a.rows.some(r=>typeof r.server_id!=="string"||(r.name!==null&&typeof r.name!=="string")||!Object.hasOwn(labels,r.status)||(r.checked_at_ms!==null&&(!Number.isSafeInteger(r.checked_at_ms)||r.checked_at_ms<=0))||(r.latency_ms!==null&&(!Number.isFinite(r.latency_ms)||r.latency_ms<0))))throw new CloudflareApiError(502,"invalid_monitoring");
  return a;
 },staleTime:15000,refetchInterval:30000,retry:false});
 const rows=q.isSuccess?q.data.rows:[];
 return <div className="space-y-5"><div><h1 className="text-2xl font-bold">Central Inteligente</h1><p className="text-muted-foreground">Últimas medições DNS reais na Cloudflare. Medições acima de 15 minutos são indicadas como atrasadas; DNS respondendo não comprova funcionamento do serviço IPTV.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void q.refetch()} disabled={q.isFetching}>Atualizar</Button><Link to="/app/falhas" className="px-3 py-2 text-sm text-primary">Histórico DNS</Link></div>{q.isPending?<p role="status">Consultando monitoramento...</p>:q.isError?<Card className="p-4"><p role="alert">Não foi possível verificar o estado atual. Nenhum estado será presumido.</p></Card>:<><p className="text-xs text-muted-foreground">{q.data.scope==="admin"?"Visão administrativa":"Meus servidores"} · cadastro sincronizado: {q.data.synced_at} UTC</p><div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{(Object.keys(labels) as Status[]).map(k=><button key={k} type="button" onClick={()=>setFilter(filter===k?"all":k)} aria-pressed={filter===k} className="text-left"><Card className={"p-3 "+(filter===k?"border-primary":"")}><p className="text-xs">{labels[k]}</p><p className="text-2xl font-semibold">{rows.filter(r=>r.status===k).length}</p></Card></button>)}</div><Input placeholder="Buscar servidor" value={search} onChange={e=>setSearch(e.target.value)}/>{rows.filter(r=>(filter==="all"||r.status===filter)&&(r.name??"").toLowerCase().includes(search.toLowerCase())).map(r=><Card key={r.server_id} className="p-4 flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold">{r.name??"Servidor"}</h2><p className="text-xs text-muted-foreground">{fmt(r.checked_at_ms)}</p></div><div><p>{labels[r.status]}</p><p className="text-xs">{r.latency_ms===null?"—":r.latency_ms+" ms DNS"}</p></div></Card>)}</>}<p className="text-xs text-muted-foreground">Repriorização de filas, relatórios legados e gestão de incidentes permanecem em migração. Nenhuma configuração foi alterada.</p></div>;
}
