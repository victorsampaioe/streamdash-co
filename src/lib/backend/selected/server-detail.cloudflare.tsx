import {Link,useParams} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {fetchNativeServerSnapshot} from "@/lib/backend/native-server-snapshot";
export default function ServerDetail(){
 const {id}=useParams({from:"/_authenticated/app/servers/$id"});
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["cloudflare-server-snapshot",base],queryFn:()=>{if(!base)throw Error("Backend unavailable");return fetchNativeServerSnapshot(base)},staleTime:20000,retry:1});
 const s=q.data?.find(x=>x.server_id===id);
 return <div className="space-y-4"><Link to="/app/servers" className="text-primary">Voltar aos servidores</Link><h1 className="text-2xl font-bold">Detalhes do servidor</h1>
 {q.isPending?<p role="status">Consultando servidor...</p>:q.isError?<Card className="p-4"><p role="alert">Não foi possível consultar o servidor.</p><Button onClick={()=>void q.refetch()}>Tentar novamente</Button></Card>:!s?<p role="status">Servidor não encontrado na sua conta.</p>:<Card className="p-5 space-y-3"><h2 className="text-xl font-semibold break-all">{s.name??"Servidor"}</h2><p>Último estado espelhado: {s.current_status??"Não verificado"}</p><p>DNS: {s.dns_status??"Não verificado"}</p><p>Health score: {s.health_score??"—"}</p><p className="text-muted-foreground text-sm">Somente dados sincronizados; histórico, configurações, credenciais e execução de novas verificações ainda não estão habilitados neste ambiente.</p></Card>}</div>;
}
