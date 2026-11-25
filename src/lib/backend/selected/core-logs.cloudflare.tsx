import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {fetchAdminMonitoring,requireNativeAdmin} from "@/lib/backend/native-admin-monitoring";
export const requireAdmin=requireNativeAdmin;
export default function CoreLogsPage(){
 const q=useQuery({queryKey:["native-admin-monitoring"],queryFn:fetchAdminMonitoring,refetchInterval:30000,retry:false});
 return <div className="space-y-5"><h1 className="text-2xl font-bold">Auditoria Core Cloudflare</h1><p className="text-muted-foreground">Resultado mais recente de cada sincronização de metadados. Não é histórico de execução AWS nem comprovação de paridade completa.</p><Button variant="outline" onClick={()=>void q.refetch()} disabled={q.isFetching}>Atualizar</Button>{q.isPending?<p>Consultando...</p>:q.isError?<p role="alert">Auditoria indisponível.</p>:<><Card className="p-4"><p>Módulos com contagens correspondentes e sincronização recente</p><p className="text-3xl font-bold">{q.data.modules.filter(r=>r.verified).length}/{q.data.modules.length}</p></Card>{q.data.modules.map(r=><Card className="p-4 space-y-1" key={r.module}><h2 className="font-semibold break-all">{r.module.replace(/^auto_shadow_/,"")}</h2><p>{r.verified?"Espelho recente":"Não validado"} · Origem: {r.source_count??"—"} · Cloudflare: {r.edge_count??"—"}</p><p className="text-xs text-muted-foreground">{r.last_checked_at} UTC</p></Card>)}</>}</div>;
}
