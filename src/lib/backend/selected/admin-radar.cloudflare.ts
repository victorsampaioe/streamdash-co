import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
export async function getAdminRadarAccess():Promise<"anonymous"|"forbidden"|"allowed">{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const session=await fetchCloudflareSession(backendConfig.apiBase);
 return !session?"anonymous":session.roles.includes("admin")?"allowed":"forbidden";
}
export async function loadAdminRadar<T>():Promise<T>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const data=await cloudflareApi<{ok:boolean;verifiedOwnership:boolean;servers:unknown[];overview?:{mode?:string}}>(backendConfig.apiBase,"/v1/admin/radar");
 if(data.ok!==true||data.verifiedOwnership!==true||!Array.isArray(data.servers)||data.servers.length>400||data.overview?.mode!=="admin_preview")throw Error("Diagnóstico administrativo indisponível.");
 return data as T;
}
