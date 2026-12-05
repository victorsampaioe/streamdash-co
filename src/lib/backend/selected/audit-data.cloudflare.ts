import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
import type {AuditApi,AuditRecord,AuditResult} from "@/lib/audit-contract";
export const nativeAuditLab=true;
function base(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");return backendConfig.apiBase;}
export function useAuditApi():AuditApi{
 return {list:async()=>{
  const r=await cloudflareApi<{mode:string;records:AuditRecord[]}>(base(),"/v1/admin/audit-lab");
  if(r.mode!=="STAGING_HTTP_ONLY"||!Array.isArray(r.records))throw Error("Histórico indisponível.");
  return r.records;
 },run:async()=>{
  const r=await cloudflareApi<{results:AuditResult[];mode:"http"}>(base(),"/v1/admin/audit-lab/run",{method:"POST",body:{}});
  if(r.mode!=="http"||!Array.isArray(r.results)||r.results.some(x=>x.mode!=="http"||x.screenshot||x.status==="ok"))throw Error("Resultado inválido.");
  return r;
 },saveBrowserProbe:async()=>{throw Error("Fallback do navegador ainda não migrado.");},open:async()=>{throw Error("Capturas antigas ainda não importadas.");}};
}
