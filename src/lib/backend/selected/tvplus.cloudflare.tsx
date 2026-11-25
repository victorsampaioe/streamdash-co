import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
type Order={order_id:string;status:string;amount_cents:number;period_index:number;created_at_ms:number;updated_at_ms:number};
const statuses:Record<string,string>={reserved:"Reservado",creating_customer:"Preparando Pix",creating_payment:"Emitindo Pix",awaiting_payment:"Aguardando pagamento",paid:"Pagamento registrado",fulfilling:"Em processamento",delivered:"Entrega registrada",needs_review:"Em análise",cancelled:"Cancelado",refunded:"Estornado"};
const integer=(n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
export default function TVPlusExpressStore(){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["native-tvplus-orders",base],queryFn:async()=>{
 if(!base)throw Error("Backend unavailable");
 const a=await cloudflareApi<{ok:boolean;mode:string;items:Order[]}>(base,"/v1/tvplus/orders");
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||!Array.isArray(a.items)||a.items.length>100||a.items.some(r=>typeof r.order_id!=="string"||typeof r.status!=="string"||!integer(r.amount_cents)||!integer(r.period_index)||r.period_index<1||!integer(r.created_at_ms)||!integer(r.updated_at_ms)))throw new CloudflareApiError(502,"invalid_tvplus_orders");
 return a;
 },staleTime:30000,retry:false,refetchInterval:45000});
 return <div className="space-y-5"><h1 className="text-2xl font-bold">TV+ Express</h1><p className="text-muted-foreground">Histórico individual de pedidos registrados no banco Cloudflare. Emissão de Pix, compra e recuperação do código ainda não estão habilitadas neste ambiente de migração.</p><Button variant="outline" disabled={q.isFetching} onClick={()=>void q.refetch()}>Atualizar pedidos</Button>{q.isPending?<p role="status">Consultando...</p>:q.isError?<Card className="p-4"><p role="alert">Não foi possível consultar os pedidos.</p></Card>:<>{q.data.items.map(r=><Card className="space-y-2 p-4" key={r.order_id}><h2 className="font-semibold">{statuses[r.status]??"Estado não reconhecido"}</h2><p>{new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(r.amount_cents/100)}</p><p className="text-xs text-muted-foreground">{new Date(r.created_at_ms).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})}</p></Card>)}{!q.data.items.length&&<Card className="p-4"><p>Nenhum pedido de produção registrado neste banco.</p></Card>}</>}</div>;
}
