import {useQuery} from "@tanstack/react-query";
import {useState} from "react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Link} from "@tanstack/react-router";
import {backendConfig} from "@/lib/backend/mode";
import {fetchDnsHistory} from "@/lib/backend/native-dns-history";
import {dnsEvidenceCsv} from "@/lib/backend/dns-evidence-export";
export default function EvidenceLibrary(){
 const base=backendConfig.apiBase,[selected,setSelected]=useState("");
 const q=useQuery({queryKey:["native-dns-history",base],queryFn:()=>{if(!base)throw Error("Backend unavailable");return fetchDnsHistory(base)},staleTime:60000,retry:false});
 const row=q.isSuccess?q.data.rows.find(r=>r.server_id===selected):undefined;
 function download(){
  if(!q.isSuccess||!row||row.total===0)return;
  const blob=new Blob([dnsEvidenceCsv(row,q.data.synced_at)],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="streammonitor-evidencia-dns.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <div className="space-y-5"><h1 className="text-2xl font-bold">Evidências DNS</h1><p className="text-muted-foreground">Exporte um relatório técnico das medições reais do seu servidor nos últimos sete dias. O relatório é baixado diretamente no dispositivo. Biblioteca anterior, anexos e relatórios de incidentes ainda não foram migrados.</p><Card className="space-y-4 p-5"><Button variant="outline" onClick={()=>void q.refetch()} disabled={q.isFetching}>Atualizar medições</Button>{q.isPending?<p role="status">Consultando...</p>:q.isError?<p role="alert">Não foi possível confirmar as medições.</p>:<><label className="block text-sm" htmlFor="evidence-server">Selecione seu servidor</label><select id="evidence-server" className="w-full rounded-md border bg-background p-2" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione</option>{q.data.rows.map(r=><option value={r.server_id} key={r.server_id}>{r.name??"Servidor sem nome"}</option>)}</select>{row&&<p>{row.total} medições atribuíveis ao alvo atual · {row.downs} falhas DNS.</p>}<Button disabled={!row||row.total===0||q.isFetching} onClick={download}>Baixar relatório CSV</Button></>}<p className="text-xs text-muted-foreground">Falha DNS não comprova interrupção do serviço ou bloqueio. Nenhum arquivo é enviado ao servidor.</p></Card><Link to="/app/falhas" className="text-primary">Ver histórico DNS</Link></div>;
}
