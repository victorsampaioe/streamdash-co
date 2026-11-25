import {backendConfig} from "@/lib/backend/mode";
import {fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
// No client email can confer administrative access. The server-verified role is required.
export const ADMIN_MASTER_EMAIL="";
export const isAdminMaster=(_email:string|null|undefined):boolean=>false;
export async function checkFullAccess():Promise<boolean>{
 if(!backendConfig.apiBase)return false;
 const s=await fetchCloudflareSession(backendConfig.apiBase);
 return s?.roles.includes("admin")===true;
}
