import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
import {Card} from "@/components/ui/card";
type PublicServer={id:string;name:string;description:string|null;current_status:string;last_latency_ms:number|null;last_checked_at:string|null;ssl_days_remaining:number|null;dns_status:string|null;last_dns_check_at:string|null;monitoring_paused:boolean;dns_enabled:boolean};
type Check={status:string;checked_at:string;latency_ms:number|null};
export async function loadPublicServerStatus(slug:string):Promise<{server:PublicServer|null;checks:Check[]}>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(slug))return {server:null,checks:[]};
 try{const r=await cloudflareApi<{ok:boolean;server:PublicServer;checks:Check[]}>(backendConfig.apiBase,"/v1/public/server-status/"+slug);if(!r.ok||!r.server||!Array.isArray(r.checks)||r.checks.length>60)throw Error("Status indisponível.");return {server:r.server,checks:r.checks};}catch(e){if(e instanceof CloudflareApiError&&e.status===404)return {server:null,checks:[]};throw e;}
}
export function PublicStatusDetails({serverId:_serverId}:{serverId:string}){
 return <Card className="p-4 text-sm text-muted-foreground">A página pública exibe disponibilidade, histórico e latência. Os diagnósticos regionais detalhados e o ping permanecem privados; consulte o painel autenticado.</Card>;
}
