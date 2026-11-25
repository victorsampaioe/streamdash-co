import {Link} from "@tanstack/react-router";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {ServerIcon} from "lucide-react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {fetchNativeServerSnapshot} from "@/lib/backend/native-server-snapshot";
import {backendConfig} from "@/lib/backend/mode";
export default function ServersList(){
 if(backendConfig.mode!=="cloudflare"||!backendConfig.apiBase)throw Error("Native backend unavailable");
 return <NativeServersList apiBase={backendConfig.apiBase}/>;
}
function NativeServersList({ apiBase }: { apiBase: string }) {
  const [q,setQ]=useState("");
  const inventory=useQuery({queryKey:["cloudflare-server-snapshot",apiBase],queryFn:()=>fetchNativeServerSnapshot(apiBase),staleTime:20_000,refetchInterval:30_000,retry:1});
  const search=q.trim().toLocaleLowerCase("pt-BR");
  const rows=inventory.data?.filter(s=>[s.name,s.host].some(x=>(x??"").toLocaleLowerCase("pt-BR").includes(search)))??[];
  return <div className="space-y-4 pb-4 md:space-y-6">
    <h1 className="text-2xl font-bold">Servidores</h1>
    <Card className="p-4 text-sm text-muted-foreground">Dados sincronizados do D1. Nesta etapa, a leitura está disponível; edição, remoção e monitoramento em tempo real ainda não foram migrados.</Card>
    <Input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar servidor ou DNS..." aria-label="Buscar servidor ou DNS"/>
    {inventory.isPending ? <p role="status">Carregando servidores...</p> :
     inventory.isError ? <Card className="p-4"><p role="alert">Não foi possível consultar a lista atual.</p><Button variant="outline" onClick={()=>void inventory.refetch()}>Tentar novamente</Button></Card> :
     <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map(s=><Card key={s.server_id} className="p-4 space-y-2"><div className="flex items-center gap-2"><ServerIcon className="h-5 w-5 text-primary"/><h2 className="font-semibold break-all"><Link to="/app/servers/$id" params={{id:s.server_id}}>{s.name??"Servidor"}</Link></h2></div><p className="text-sm text-muted-foreground break-all">{s.host??"DNS não informado"}</p><p className="text-sm">Último estado espelhado: {s.current_status??"Não verificado"}</p><p className="text-sm">DNS: {s.dns_status??"Não verificado"}</p></Card>)}{!rows.length&&<p>Nenhum servidor encontrado.</p>}</div>}
  </div>;
}

