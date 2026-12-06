import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export const mcpConnectionAvailable=false;
type ActivityRow={id:string;tool:string;outcome:string;detail:string|null;client_id:string|null;created_at:string};
export async function loadMcpActivity():Promise<ActivityRow[]>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const r=await cloudflareApi<{mode:string;connectionAvailable:boolean;rows:ActivityRow[]}>(backendConfig.apiBase,"/v1/mcp/activity");
 if(r.mode!=="STAGING_READ_ONLY"||r.connectionAvailable!==false||!Array.isArray(r.rows))throw Error("Histórico indisponível.");
 return r.rows;
}
