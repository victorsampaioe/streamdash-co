import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export const achievementsReadOnly=true;
type Achievement={code:string;emoji:string;title:string;description:string};
type Unlocked={achievement_code:string;unlocked_at:string;server_id:string|null};
export async function loadAchievements():Promise<{catalog:Achievement[];unlocked:Unlocked[]}>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const r=await cloudflareApi<{ok:boolean;mode:string;catalog:Achievement[];unlocked:Unlocked[]}>(backendConfig.apiBase,"/v1/achievements");
 if(r.ok!==true||r.mode!=="STAGING_READ_ONLY"||!Array.isArray(r.catalog)||!Array.isArray(r.unlocked))throw Error("Conquistas indisponíveis.");
 return r;
}
export function useEvaluateAchievements(){return async():Promise<{granted:number}>=>{throw Error("Avaliação de novas conquistas ainda em migração.");}}
