import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export const achievementPreview=true;
async function load(){
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const r=await cloudflareApi<{ok:boolean;mode:string;catalog:unknown[];unlocked:unknown[];eligibleCount:number}>(backendConfig.apiBase,"/v1/achievements");
 if(r.ok!==true||r.mode!=="STAGING_READ_ONLY"||!Array.isArray(r.catalog)||!Array.isArray(r.unlocked)||!Number.isSafeInteger(r.eligibleCount)||r.eligibleCount<0)throw Error("Conquistas indisponíveis.");
 return r;
}
export async function loadAchievementCatalog<T>():Promise<T[]>{return (await load()).catalog as T[];}
export async function loadUnlockedAchievements<T>():Promise<T[]>{return (await load()).unlocked as T[];}
export function useEvaluateAchievements(){
 return async()=>({granted:0,preview:true,eligibleCount:(await load()).eligibleCount});
}
