import {supabase} from "@/integrations/supabase/client";
import {GlobalCheckMap} from "@/components/global-check-map";
export function PublicRegionPanel({serverId}:{serverId:string;regions?:RegionStat[]}){return <GlobalCheckMap serverId={serverId}/>;}
export async function loadPublicStatus(slug:string){
 const [s,c]=await Promise.all([(supabase as any).rpc("get_public_status_v2",{_slug:slug}),supabase.rpc("get_public_checks",{_slug:slug,_limit:60})]);
 if(s.error||c.error)throw Error("Não foi possível consultar o status.");
 return {server:(s.data as any[])?.[0]??null,checks:c.data??[],regions:[] as RegionStat[]};
}
export type RegionStat={region_code:string;total:number;ups:number;downs:number;avg_ms:number|null;p95_ms:number|null;min_ms:number|null;max_ms:number|null};
