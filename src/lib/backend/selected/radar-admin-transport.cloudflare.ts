import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export {requireAdminRoute as requireRadarAdmin} from "@/lib/backend/selected/admin-route-guard";
export async function fetchAdminRadar():Promise<unknown>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível");
 return cloudflareApi<unknown>(backendConfig.apiBase,"/v1/admin/radar-bloqueios");
}
