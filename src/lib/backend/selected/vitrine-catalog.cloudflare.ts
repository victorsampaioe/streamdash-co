import {backendConfig} from "@/lib/backend/mode";
import {CloudflareApiError,cloudflareApi} from "@/lib/backend/cloudflare-client";
import type {VitrineDetailResponse,VitrineFeedResponse} from "@/lib/vitrine-studio-contract";

function base(){if(!backendConfig.apiBase)throw new CloudflareApiError(503,"backend_unavailable");return backendConfig.apiBase}
export function useVitrineCatalog(){
 return {
  getFeed:(input:{feed:"movie_recent"|"tv_recent";query?:string})=>cloudflareApi<VitrineFeedResponse>(base(),"/v1/vitrine/catalog",{method:"POST",body:{...input}}),
  getDetail:(input:{media:"movie"|"tv";id:number})=>cloudflareApi<VitrineDetailResponse>(base(),"/v1/vitrine/catalog/detail",{method:"POST",body:{...input}}),
 };
}
