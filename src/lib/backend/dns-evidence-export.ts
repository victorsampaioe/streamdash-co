import type {DnsHistoryRow} from "./native-dns-history";
// Protect CSV consumers against spreadsheet formula execution.
const cell=(value:string|number|null)=>{
 const s=value===null?"":String(value);
 return '"'+(/^\s*[=+@\-]/.test(s)?"'":"")+s.replace(/"/g,'""')+'"';
};
const date=(v:number|null)=>v===null?"":new Date(v).toISOString();
export function dnsEvidenceCsv(row:DnsHistoryRow,syncedAt:string,now=new Date()){
 const lines=[["Stream Monitor — Relatório de medições DNS"],["Gerado em UTC",now.toISOString()],["Sincronização de cadastro UTC",syncedAt],["Servidor",row.name??"Servidor"],["Identificador",row.server_id],["Janela máxima (dias)",7],["Primeira medição UTC",date(row.earliest_ms)],["Última medição UTC",date(row.latest_ms)],["Total de medições",row.total],["Respostas DNS",row.ups],["Falhas DNS",row.downs],["Outros estados",row.total-row.ups-row.downs],["Observação","Medições atribuíveis ao alvo atual. Ausência de dados não confirma disponibilidade. DNS não comprova reprodução audiovisual. Não constitui auditoria independente."]];
 return "\uFEFF"+lines.map(r=>r.map(cell).join(";")).join("\r\n");
}
