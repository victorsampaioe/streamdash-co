import {Link} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {ServerIcon,CreditCard,Gauge} from "lucide-react";
import {Card} from "@/components/ui/card";
import {Alert,AlertDescription} from "@/components/ui/alert";
import {Button} from "@/components/ui/button";
import {fetchNativeAccountSnapshot} from "@/lib/backend/native-account-snapshot";
import {fetchNativeServerSnapshot} from "@/lib/backend/native-server-snapshot";
import {backendConfig} from "@/lib/backend/mode";
export default function Dashboard(){
 if(backendConfig.mode!=="cloudflare"||!backendConfig.apiBase)throw Error("Native backend unavailable");
 return <NativeDashboard apiBase={backendConfig.apiBase}/>;
}
function NativeDashboard({apiBase}:{apiBase:string}) {
 const account=useQuery({queryKey:["native-account-snapshot",apiBase],queryFn:()=>fetchNativeAccountSnapshot(apiBase),staleTime:30_000,retry:1});
 const inventory=useQuery({queryKey:["cloudflare-server-snapshot",apiBase],queryFn:()=>fetchNativeServerSnapshot(apiBase),staleTime:20_000,refetchInterval:30_000,retry:1});
 const cards=[{label:"Servidores registrados",value:inventory.isSuccess?String(inventory.data.length):"—",Icon:ServerIcon},{label:"Assinaturas vigentes no espelho",value:account.isSuccess?String(account.data.active_subscriptions_snapshot.length):"—",Icon:CreditCard},{label:"Créditos da carteira",value:account.isSuccess&&account.data.wallet_credits!==null?String(account.data.wallet_credits):"—",Icon:Gauge}];
 return <div className="space-y-6"><div><h1 className="text-2xl font-bold">Dashboard</h1><p className="text-muted-foreground">Olá, {account.data?.profile.display_name??account.data?.profile.username??"bem-vindo"}.</p></div><Alert><AlertDescription>Consulta dos dados sincronizados na Cloudflare. Os estados espelhados não são medições em tempo real; operações de escrita ainda não estão habilitadas.</AlertDescription></Alert>
 <div className="grid gap-4 sm:grid-cols-3">{cards.map(({label,value,Icon})=><Card key={label} className="p-4 space-y-2"><Icon className="h-5 w-5 text-primary"/><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value}</p></Card>)}</div>
 {(account.isError||inventory.isError)&&<Card className="p-4 space-y-2"><p role="alert">Não foi possível carregar todos os dados. Nenhuma assinatura foi alterada.</p><Button onClick={()=>{void account.refetch();void inventory.refetch();}}>Tentar novamente</Button></Card>}
 <div className="flex flex-wrap gap-3"><Link to="/app/servers"><Button variant="outline">Meus servidores</Button></Link><Link to="/app/subscription"><Button variant="outline">Minha assinatura</Button></Link></div></div>;
}

