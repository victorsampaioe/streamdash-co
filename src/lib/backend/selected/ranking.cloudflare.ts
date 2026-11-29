import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export async function loadRanking<T>(kind:"iptv"|"stability"):Promise<T[]>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const data=await cloudflareApi<{ok:boolean;iptv:unknown[];stability:unknown[]}>(backendConfig.apiBase,"/v1/ranking");
 if(data.ok!==true||!Array.isArray(data[kind]))throw Error("Ranking indisponível.");
 return data[kind] as T[];
}
