import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export const rafflesReadOnly=true;
export async function raffle<T>(action:string,data:unknown={}):Promise<T>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 if(!["access","drafts","open","history"].includes(action))throw Error("Alterações de sorteios ainda não foram liberadas no ambiente de migração.");
 let path="/v1/raffles/"+action;
 if(action==="history"){
  const page=(data as {page?:unknown})?.page;
  if(typeof page!=="number"||!Number.isSafeInteger(page)||page<0||page>1000)throw Error("Página inválida.");
  path+="?page="+page;
 }
 return cloudflareApi<T>(backendConfig.apiBase,path);
}
