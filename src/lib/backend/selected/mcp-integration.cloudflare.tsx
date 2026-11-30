import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Bot,ShieldCheck} from "lucide-react";
import {toast} from "sonner";
const URL_PILOT="https://staging.streammonitor.site/mcp-pilot";
async function load(){
 if(window.location.origin!=="https://staging.streammonitor.site")throw Error("Ambiente não autorizado.");
 const r=await fetch("/oauth-pilot/account",{credentials:"same-origin",cache:"no-store",redirect:"error",headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("Integração em homologação ainda indisponível.");
 const d=await r.json();
 if(d.mode!=="STAGING_PILOT"||d.endpoint!==URL_PILOT||d.available!==true||typeof d.syntheticWrites!=="boolean")throw Error("Resposta não validada.");
 return d as {mode:"STAGING_PILOT";endpoint:string;available:true;syntheticWrites:boolean};
}
export default function McpIntegration(){
 const q=useQuery({queryKey:["native-mcp-account"],queryFn:load,retry:false,staleTime:0,refetchInterval:30000});
 return <div className="sm-page space-y-4"><h1 className="text-2xl font-bold flex items-center gap-2"><Bot/>Integração com IA</h1><Card className="p-5 space-y-3"><h2 className="font-semibold">Cloudflare · Homologação</h2><p className="text-sm text-muted-foreground">As conexões do emissor anterior precisam ser autorizadas novamente. O acesso de produção permanece no emissor atual enquanto a migração não for liberada.</p>{q.isPending?<p role="status">Verificando disponibilidade...</p>:q.isError?<><p role="alert" className="text-sm text-amber-400">A nova conexão ainda não está liberada para esta conta.</p><Button variant="outline" onClick={()=>void q.refetch()}>Verificar novamente</Button></>:q.data?<><p className="text-sm">Endpoint de teste:</p><code className="block break-all text-sm">{q.data.endpoint}</code><Button onClick={()=>void navigator.clipboard.writeText(q.data.endpoint).then(()=>toast.success("URL copiada")).catch(()=>toast.error("Não foi possível copiar."))}>Copiar URL</Button><p className="text-sm">Adicione o endpoint como conector personalizado e autorize com sua conta de homologação. {q.data.syntheticWrites?"Alterações permitidas somente em servidores sintéticos .test.":"Somente consultas, sem alterações."}</p></>:null}</Card><Card className="p-5 text-sm space-y-2"><h2 className="font-semibold flex items-center gap-2"><ShieldCheck size={16}/>Proteção</h2><p>O acesso depende da sessão, do consentimento e da elegibilidade da conta. O histórico de ações e o gerenciamento de autorizações anteriores ainda não foram migrados.</p></Card></div>;
}
