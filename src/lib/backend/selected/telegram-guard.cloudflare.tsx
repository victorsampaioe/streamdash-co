import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
type Row={outbox_id:string;status:string;source:string|null;attempts:number;created_at:string;delivered_at:string|null};
const labels:Record<string,string>={pending:"Pendente",sending:"Enviando",sent:"Entregue",dead:"Falha definitiva"};
export default function Page(){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["native-telegram-guard",base],queryFn:async()=>{
  if(!base)throw Error("Backend unavailable");
  const a=await cloudflareApi<{ok:boolean;mode:string;synced_at:string;counts:{status:string;total:number}[];recent:Row[]}>(base,"/v1/admin/telegram-outbox");
  if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||typeof a.synced_at!=="string"||!Array.isArray(a.counts)||a.counts.some(c=>typeof c.status!=="string"||!Number.isSafeInteger(c.total)||c.total<0)||!Array.isArray(a.recent)||a.recent.some(r=>typeof r.outbox_id!=="string"||typeof r.status!=="string"||!Number.isSafeInteger(r.attempts)||r.attempts<0||typeof r.created_at!=="string"))throw new CloudflareApiError(502,"invalid_outbox");
  return a;
 },refetchInterval:30000,staleTime:15000,retry:false});
 return <div className="space-y-4"><h1 className="text-2xl font-bold">Telegram Delivery Guard</h1><p className="text-muted-foreground">Histórico sincronizado de entregas. O reenvio automático pela nova infraestrutura ainda não está habilitado.</p>{q.isPending?<p>Consultando fila...</p>:q.isError?<Card className="p-4"><p role="alert">Fila indisponível ou acesso não autorizado.</p><Button onClick={()=>void q.refetch()}>Tentar novamente</Button></Card>:<><p className="text-xs text-muted-foreground">Sincronização: {q.data.synced_at} UTC</p><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{q.data.counts.map(c=><Card className="p-4" key={c.status}><p>{labels[c.status]??c.status}</p><p className="text-2xl font-bold">{c.total}</p></Card>)}</div><h2 className="font-semibold">Últimos registros</h2>{q.data.recent.map(r=><Card key={r.outbox_id} className="p-3 text-sm flex flex-wrap gap-3"><span>{labels[r.status]??r.status}</span><span>{r.source??"—"}</span><span>Tentativas: {r.attempts}</span><span>{r.created_at}</span></Card>)}</>}</div>;
}
