import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {fetchDnsHistory} from "@/lib/backend/native-dns-history";
const fmt=(n:number|null)=>n===null?"Sem medição":new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(n);
export default function HistoricalFailures(){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["native-dns-history",base],queryFn:async()=>{
  if(!base)throw Error("Backend unavailable");
  return fetchDnsHistory(base);
 },staleTime:60000,retry:false});
 const total=q.data?.rows.reduce((a,r)=>a+r.total,0)??0,downs=q.data?.rows.reduce((a,r)=>a+r.downs,0)??0;
 return <div className="space-y-4"><h1 className="text-2xl font-bold">Histórico de verificações DNS</h1><p className="text-muted-foreground">Medições reais na Cloudflare nos últimos 7 dias, limitadas ao histórico do alvo atual. Uma falha DNS não prova interrupção de reprodução IPTV. Histórico legado de incidentes e gráficos HTTP ainda não estão disponíveis nesta página.</p><Button variant="outline" onClick={()=>void q.refetch()} disabled={q.isFetching}>Atualizar</Button>{q.isPending?<p role="status">Consultando histórico...</p>:q.isError?<Card className="p-4"><p role="alert">Histórico indisponível. Não foi possível confirmar o estado dos servidores.</p></Card>:<><div className="grid grid-cols-2 gap-3"><Card className="p-4"><p>Medições DNS</p><p className="text-2xl font-bold">{total.toLocaleString("pt-BR")}</p></Card><Card className="p-4"><p>Medições com falha</p><p className="text-2xl font-bold">{downs.toLocaleString("pt-BR")}</p></Card></div>{q.data.rows.map(r=><Card key={r.server_id} className="p-4 space-y-1"><h2 className="font-semibold">{r.name??"Servidor sem nome"}</h2><p>{r.total?r.downs+" falhas em "+r.total+" medições":"Sem medições atribuíveis ao alvo atual"}</p><p className="text-xs text-muted-foreground">Última medição: {fmt(r.latest_ms)}</p></Card>)}{!q.data.rows.length&&<p>Nenhum servidor cadastrado.</p>}</>}</div>;
}
