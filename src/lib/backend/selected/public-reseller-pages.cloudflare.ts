import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
export async function loadPublicResellerPage<T>(kind:"site"|"status",slug:string):Promise<T|null>{
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 if(!/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug))return null;
 try{
  const result=await cloudflareApi<{ok:boolean;page:T}>(backendConfig.apiBase,"/v1/public/reseller/"+kind+"/"+slug);
  if(result.ok!==true||!result.page)throw Error("Public page unavailable");
  return result.page;
 }catch(e){if(e instanceof CloudflareApiError&&e.status===404)return null;throw e;}
}
