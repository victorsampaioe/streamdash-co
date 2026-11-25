import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {PLANS,CREDIT_PACKS,formatBRL} from "@/lib/payments";
import {fetchNativeAccountSnapshot} from "@/lib/backend/native-account-snapshot";
const planLabel=(p:string)=>[...PLANS,...CREDIT_PACKS].find(x=>x.id===p)?.name??p;
import {backendConfig} from "@/lib/backend/mode";
export default function SubscriptionPage(){
 if(backendConfig.mode!=="cloudflare"||!backendConfig.apiBase)throw Error("Native backend unavailable");
 return <NativeSubscriptionPage apiBase={backendConfig.apiBase}/>;
}
function NativeSubscriptionPage({apiBase}:{apiBase:string}) {
  const account=useQuery({queryKey:["native-account-snapshot",apiBase],queryFn:()=>fetchNativeAccountSnapshot(apiBase),staleTime:30_000,retry:1});
  const formatDate=(v:string|null)=>v?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(v)):"—";
  if(account.isPending)return <Card className="p-6" role="status">Consultando assinatura...</Card>;
  if(account.isError||!account.data)return <Card className="p-6 space-y-3"><p role="alert">Não foi possível consultar sua assinatura. Isso não significa que ela expirou.</p><Button variant="outline" onClick={()=>void account.refetch()}>Tentar novamente</Button></Card>;
  const data=account.data;
  return <div className="space-y-6"><h1 className="text-2xl font-bold">Minha assinatura</h1>
   <Card className="p-4 text-sm text-muted-foreground">Consulta de dados sincronizados na Cloudflare. Compra e renovação por Pix ainda não estão habilitadas neste ambiente.</Card>
   <Card className="p-5 space-y-3"><h2 className="font-semibold">Assinaturas registradas</h2>{data.subscriptions.length?data.subscriptions.map(s=><div key={s.subscription_id} className="flex flex-wrap justify-between gap-2 border-b pb-2"><span>{planLabel(s.plan)} · {s.status}</span><span>Vencimento: {formatDate(s.expires_at)}</span></div>):<p>Nenhum registro de assinatura.</p>}{data.wallet_credits!==null&&<p>Saldo registrado da revenda: {data.wallet_credits} créditos</p>}</Card>
   <Card className="p-5 space-y-3"><h2 className="font-semibold">Pagamentos recentes</h2>{data.payments.length?data.payments.map(p=><div key={p.payment_id} className="flex flex-wrap justify-between gap-2 border-b pb-2"><span>{formatBRL(p.amount_cents)} · {p.status}</span><span>{formatDate(p.paid_at)}</span></div>):<p>Nenhum registro de pagamento.</p>}</Card>
  </div>;
}

