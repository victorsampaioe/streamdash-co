import {backendConfig} from "@/lib/backend/mode";
import {fetchCloudflareSession,cloudflareLogout,CloudflareApiError} from "@/lib/backend/cloudflare-client";
export const shellBackendNative=true;
async function session(){
 if(!backendConfig.apiBase)throw new CloudflareApiError(503,"backend_unavailable");
 return fetchCloudflareSession(backendConfig.apiBase);
}
// Roles come only from the server-verified Cloudflare session.
export async function fetchNavigationAdminAccess(){return (await session())?.roles.includes("admin")===true}
export async function fetchUserRoles(_strict:boolean):Promise<string[]>{return (await session())?.roles??[]}
// No email grants designer access natively; partner membership has no native API yet (fail closed).
export async function fetchIsDesignerMaster(){return false}
export async function fetchIsAppPartner(){return false}
export async function signOutBackend(){if(backendConfig.apiBase)await cloudflareLogout(backendConfig.apiBase)}
export async function fetchTelegramChannels():Promise<{target:string|null;enabled:boolean}[]|null>{return null}
export async function fetchHasAdminRole(userId:string){const s=await session();return s?.user.id===userId&&s.roles.includes("admin")}
