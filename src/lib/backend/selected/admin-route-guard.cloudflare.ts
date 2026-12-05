import {redirect} from "@tanstack/react-router";
import {backendConfig} from "@/lib/backend/mode";
import {fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
export async function requireAdminRoute(){
 if(!backendConfig.apiBase)throw Error("Backend indisponível");
 const s=await fetchCloudflareSession(backendConfig.apiBase);
 if(!s)throw redirect({to:"/auth"});
 if(!s.roles.includes("admin"))throw redirect({to:"/app"});
}
