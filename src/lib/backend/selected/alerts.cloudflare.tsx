import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
type Channel={channel_id:string;name:string;enabled:number};
export default function AlertsPage(){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["native-alert-channels",base],queryFn:async()=>{
  if(!base)throw Error("Backend unavailable");
  const a=await cloudflareApi<{ok:boolean;mode:string;channels:Channel[];synced_at:string}>(base,"/v1/alert-channels");
  if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||!Array.isArray(a.channels)||a.channels.some(c=>typeof c.channel_id!=="string"||typeof c.name!=="string"||![0,1].includes(c.enabled))||typeof a.synced_at!=="string")throw new CloudflareApiError(502,"invalid_alert_snapshot");
  return a;
 },staleTime:20000,retry:false});
 return <div className="space-y-4"><h1 className="text-2xl font-bold">Alertas Telegram</h1><p className="text-muted-foreground">Canais registrados no espelho Cloudflare. O estado habilitado não confirma entrega de mensagens. Alterações e envio de teste continuam no sistema atual.</p>{q.isPending?<p role="status">Consultando canais...</p>:q.isError?<Card className="p-4"><p role="alert">Não foi possível consultar os canais.</p><Button onClick={()=>void q.refetch()}>Tentar novamente</Button></Card>:<><p className="text-xs text-muted-foreground">Sincronização: {q.data.synced_at} UTC</p>{q.data.channels.map(c=><Card className="p-4 flex justify-between gap-3" key={c.channel_id}><span>{c.name}</span><span>{c.enabled===1?"Habilitado no espelho":"Desabilitado"}</span></Card>)}{!q.data.channels.length&&<p>Nenhum canal registrado.</p>}</>}</div>;
}
