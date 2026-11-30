import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export const visualAuditStorage="Homologação Cloudflare: novas capturas privadas no R2. Capturas históricas ainda dependem da transferência de arquivos.";
type Row={id:string;label:string;target_url:string;status:string;http_status:number|null;duration_ms:number|null;screenshot_storage_path:string|null;checked_at:string|null;diagnostic:string|null;probe_mode:string|null;legacy_capture:number};
type Result={checkId:string;label:string;url:string;status:string;httpStatus:number|null;durationMs:number;mode:"browser"|"http";screenshot:boolean;diagnostic:string|null};
type Probe={checkId:string;httpStatus:number|null;durationMs:number;hasExpectedContent:boolean;errorCode:"none"|"browser_network_failure"|"browser_timeout"|"browser_invalid_response"};
function base(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");return backendConfig.apiBase;}
export async function loadVisualAudit(){
 const r=await cloudflareApi<{ok:boolean;mode:string;rows:Row[]}>(base(),"/v1/admin/visual-audit");
 if(!r.ok||r.mode!=="STAGING_PILOT"||!Array.isArray(r.rows)||r.rows.length>75)throw Error("Histórico indisponível.");
 return r.rows;
}
export function useRunVisualAudit(){return async()=>cloudflareApi<{results:Result[];mode:"browser"|"http"}>(base(),"/v1/admin/visual-audit/run",{method:"POST",body:{}});}
export function useSaveVisualAuditProbe(){return async({data}:{data:Probe})=>cloudflareApi<{updated:boolean;status:string}>(base(),"/v1/admin/visual-audit/probe",{method:"POST",body:data});}
export async function openVisualAuditCapture(id:string){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw Error("Captura inválida.");
 window.open(base()+"/v1/admin/visual-audit/capture?id="+id,"_blank","noopener,noreferrer");
}
