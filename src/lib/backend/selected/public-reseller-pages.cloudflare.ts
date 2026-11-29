import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
export async function loadPublicResellerPage<T>(kind:"site"|"status"|"help",slug:string):Promise<T|null>{
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 if(!/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug))return null;
 try{
  const result=await cloudflareApi<{ok:boolean;page:T}>(backendConfig.apiBase,"/v1/public/reseller/"+kind+"/"+slug);
  if(result.ok!==true||!result.page)throw Error("Public page unavailable");
  return result.page;
 }catch(e){if(e instanceof CloudflareApiError&&e.status===404)return null;throw e;}
}

export async function loadPublicHelpResolutions(slug:string,serverId:string,symptom:string):Promise<{solution:string;outcome:string}[]>{
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 if(!/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug)||!/^[a-f0-9-]{36}$/.test(serverId)||!["buffer","black","login","vod","live","audio","other"].includes(symptom))throw Error("Invalid help selection");
 const r=await cloudflareApi<{ok:boolean;page:{solution:string;outcome:string}[]}>(backendConfig.apiBase,"/v1/public/reseller/help/"+slug+"/"+serverId+"/"+symptom);
 if(r.ok!==true||!Array.isArray(r.page))throw Error("Help resolutions unavailable");
 return r.page;
}
