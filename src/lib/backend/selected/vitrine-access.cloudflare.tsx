import {type ReactNode} from "react";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
export function usePremiumVitrineAccess(){
 return async()=>{
  if(!backendConfig.apiBase)throw Error("Backend indisponível.");
  const r=await cloudflareApi<{ok:boolean;mode:string;allowed:boolean;preview:boolean}>(backendConfig.apiBase,"/v1/vitrines/access");
  if(r.ok!==true||r.mode!=="STAGING_READ_ONLY"||typeof r.allowed!=="boolean"||typeof r.preview!=="boolean"||r.allowed===r.preview)throw Error("Acesso não confirmado.");
  return {allowed:r.allowed,preview:r.preview};
 };
}
export function VitrinePreviewShell({children}:{children:ReactNode}){return <main className="mx-auto w-full max-w-6xl p-4 sm:p-8">{children}</main>;}
export async function checkVitrineAdmin(expectedOwner:string){
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const s=await fetchCloudflareSession(backendConfig.apiBase);
 if(!s||s.user.id!==expectedOwner)throw Error("Sessão indisponível.");
 return s.roles.includes("admin");
}
