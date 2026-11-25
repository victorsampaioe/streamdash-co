import {cloudflareApi,CloudflareApiError} from "./cloudflare-client";
export type DnsHistoryRow={server_id:string;name:string|null;total:number;downs:number;ups:number;latest_ms:number|null;earliest_ms:number|null};
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const timestamp=(n:number|null)=>n===null||Number.isSafeInteger(n)&&n>0;

export async function fetchDnsHistory(base:string){
  if(!base)throw Error("Backend unavailable");
  const a=await cloudflareApi<{ok:boolean;mode:string;period_days:number;synced_at:string;rows:DnsHistoryRow[]}>(base,"/v1/dns-history");
  if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||a.period_days!==7||typeof a.synced_at!=="string"||!Array.isArray(a.rows)||a.rows.some(r=>typeof r.server_id!=="string"||(r.name!==null&&typeof r.name!=="string")||!count(r.total)||!count(r.downs)||!count(r.ups)||r.downs+r.ups>r.total||!timestamp(r.latest_ms)||!timestamp(r.earliest_ms)))throw new CloudflareApiError(502,"invalid_dns_history");
  return a;
}
