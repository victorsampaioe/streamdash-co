import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
import {Card} from "@/components/ui/card";
export type RegionStat={region_code:string;total:number;ups:number;downs:number;avg_ms:number|null;p95_ms:number|null;min_ms:number|null;max_ms:number|null};
type Check={status:string;checked_at:string;latency_ms:number|null};
export async function loadPublicStatus(slug:string):Promise<{server:any;checks:Check[];regions:RegionStat[]}>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 if(!/^[a-z0-9-]{1,64}$/.test(slug))return {server:null,checks:[],regions:[]};
 try{
  const r=await cloudflareApi<{ok:boolean;mode:string;server:any;checks:Check[];regions:RegionStat[]}>(backendConfig.apiBase,"/v1/public/server-status/"+slug);
  if(r.ok!==true||r.mode!=="STAGING_READ_ONLY"||!r.server||!Array.isArray(r.checks)||!Array.isArray(r.regions))throw Error("Status indisponível.");
  return r;
 }catch(e){if(e instanceof CloudflareApiError&&e.status===404)return {server:null,checks:[],regions:[]};throw e;}
}
export function PublicRegionPanel({regions=[]}:{serverId:string;regions?:RegionStat[]}){
 return <Card className="p-5 space-y-3"><h2 className="font-semibold">Medições por região — últimas 24h</h2><p className="text-xs text-muted-foreground">Somente estatísticas autorizadas para publicação. Mapa interativo e diagnósticos privados ainda em migração.</p>{regions.length===0?<p className="text-sm text-muted-foreground">Nenhuma medição regional disponível.</p>:<div className="grid sm:grid-cols-2 gap-3">{regions.map(r=><div key={r.region_code} className="rounded-xl border p-3"><strong>{r.region_code}</strong><p className="text-sm">Latência média: {r.avg_ms===null?"—":r.avg_ms+" ms"}</p><p className="text-xs text-muted-foreground">{r.ups} respostas OK de {r.total} medições · {r.downs} falhas</p></div>)}</div>}</Card>;
}
