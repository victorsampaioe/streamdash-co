import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
import {fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
type Entry={transaction_id:string;amount:number;type:string;created_at:string};
type Finance={ok:boolean;mode:string;wallet:{credits:number;updated_at:string|null}|null;reseller_credit_history:Entry[]};
export default function ResellerDashboard(){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["native-reseller-wallet",base],queryFn:async()=>{
  if(!base)throw Error("Backend unavailable");
  const s=await fetchCloudflareSession(base);
  if(!s?.roles.some(r=>["admin","reseller","sub_reseller"].includes(r)))throw new CloudflareApiError(403,"forbidden");
  const a=await cloudflareApi<Finance>(base,"/v1/account/finance");
  if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||!Array.isArray(a.reseller_credit_history)||a.reseller_credit_history.some(e=>typeof e.transaction_id!=="string"||!Number.isSafeInteger(e.amount)||typeof e.type!=="string"||!Number.isFinite(Date.parse(e.created_at)))||!(a.wallet===null||(a.wallet&&Number.isSafeInteger(a.wallet.credits)&&a.wallet.credits>=0)))throw new CloudflareApiError(502,"invalid_wallet_snapshot");
  return a;
 },staleTime:20000,retry:false});
 return <div className="space-y-4"><h1 className="text-2xl font-bold">Painel do Revendedor</h1><p className="text-muted-foreground">Consulta de carteira e até 100 registros de movimentação sincronizados. Transferência, compra de créditos, cadastro de clientes e gestão de rede ainda não estão habilitados neste ambiente.</p>{q.isPending?<p role="status">Consultando carteira...</p>:q.isError?<Card className="p-4"><p role="alert">Carteira indisponível ou acesso não autorizado.</p><Button onClick={()=>void q.refetch()}>Tentar novamente</Button></Card>:<><Card className="p-5"><p>Saldo registrado</p><p className="text-3xl font-bold">{q.data.wallet?.credits??"—"}</p></Card><Card className="p-5 space-y-3"><h2 className="font-semibold">Movimentações recentes</h2>{q.data.reseller_credit_history.map(e=><div key={e.transaction_id} className="flex flex-wrap justify-between gap-2 border-b pb-2"><span>{e.type} · {e.amount} créditos</span><span>{new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(e.created_at))}</span></div>)}{!q.data.reseller_credit_history.length&&<p>Nenhuma movimentação registrada.</p>}</Card></>}</div>;
}
