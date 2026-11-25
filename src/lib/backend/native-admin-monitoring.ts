import {redirect} from "@tanstack/react-router";
import {backendConfig} from "./mode";
import {cloudflareApi,CloudflareApiError,fetchCloudflareSession} from "./cloudflare-client";
export async function requireNativeAdmin(){
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 const session=await fetchCloudflareSession(backendConfig.apiBase);
 if(!session)throw redirect({to:"/auth"});
 if(!session.roles.includes("admin"))throw redirect({to:"/app"});
}
type Count={status:string;total:number;latest_ms:number};
type ModuleRow={module:string;status:string;source_count:number|null;edge_count:number|null;last_checked_at:string;verified:boolean};
export type AdminMonitoring={ok:boolean;mode:string;as_of_ms:number;window_minutes:number;modules:ModuleRow[];dns:Count[];http:(Count&{region_code:string})[];active_targets:number};
const count=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const nullableCount=(v:unknown)=>v===null||count(v);
const valid=(r:Count)=>r&&typeof r.status==="string"&&count(r.total)&&count(r.latest_ms);
export async function fetchAdminMonitoring(){
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 const a=await cloudflareApi<AdminMonitoring>(backendConfig.apiBase,"/v1/admin/monitoring");
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||a.window_minutes!==15||!count(a.as_of_ms)||!count(a.active_targets)||!Array.isArray(a.modules)||a.modules.some(r=>typeof r.module!=="string"||typeof r.status!=="string"||!nullableCount(r.source_count)||!nullableCount(r.edge_count)||typeof r.last_checked_at!=="string"||typeof r.verified!=="boolean")||!Array.isArray(a.dns)||!a.dns.every(valid)||!Array.isArray(a.http)||!a.http.every(r=>valid(r)&&typeof r.region_code==="string"))throw new CloudflareApiError(502,"invalid_admin_monitoring");
 return a;
}
