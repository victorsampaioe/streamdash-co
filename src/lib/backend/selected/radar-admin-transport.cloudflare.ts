import {redirect} from "@tanstack/react-router";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
export async function requireRadarAdmin(){
 if(!backendConfig.apiBase)throw Error("Backend indisponível");
 const s=await fetchCloudflareSession(backendConfig.apiBase);
 if(!s)throw redirect({to:"/auth"});
 if(!s.roles.includes("admin"))throw redirect({to:"/app"});
}
export async function fetchAdminRadar():Promise<unknown>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível");
 return cloudflareApi<unknown>(backendConfig.apiBase,"/v1/admin/radar-bloqueios");
}
