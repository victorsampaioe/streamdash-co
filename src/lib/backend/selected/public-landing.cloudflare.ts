import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
export async function fetchResellerLanding(slug:string):Promise<unknown>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível");
 if(!/^[a-z0-9-]{1,64}$/.test(slug))return null;
 try{
  const r=await cloudflareApi<{ok:boolean;mode:string;data:unknown}>(backendConfig.apiBase,"/v1/public/landing/"+slug);
  if(r.ok!==true||r.mode!=="STAGING_READ_ONLY")throw Error("Página indisponível");
  return r.data;
 }catch(e){if(e instanceof CloudflareApiError&&e.status===404)return null;throw e;}
}
