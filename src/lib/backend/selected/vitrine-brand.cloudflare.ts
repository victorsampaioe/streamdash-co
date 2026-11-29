import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
import type {QueryClient} from "@tanstack/react-query";
import type {CinematicBrand} from "@/lib/vitrine-cinematic.functions";
export function useVitrineBrand(){
 return async()=>{
  if(!backendConfig.apiBase)throw Error("Backend indisponível.");
  const r=await cloudflareApi<{currentOwner:string;brands:CinematicBrand[]}>(backendConfig.apiBase,"/v1/vitrine/brand");
  if(typeof r.currentOwner!=="string"||!Array.isArray(r.brands)||r.brands.length!==1||r.brands[0].owner_id!==r.currentOwner)throw Error("Identidade indisponível.");
  return r;
 };
}
export async function saveGlobalVitrineLogo(file:File,expectedOwner?:string){
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const session=await fetchCloudflareSession(backendConfig.apiBase);
 if(!session||expectedOwner&&expectedOwner!==session.user.id)throw Error("Sessão inválida. Entre novamente.");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size<32||file.size>3*1024*1024)throw Error("Envie PNG, JPG ou WebP de até 3 MB.");
 const objectUrl=URL.createObjectURL(file);
 try{
  const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Imagem inválida."));img.src=objectUrl;});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>16000000)throw Error("Logo inválida ou muito grande.");
 }finally{URL.revokeObjectURL(objectUrl);}
 const csrf=await cloudflareApi<{csrf:string}>(backendConfig.apiBase,"/auth/csrf");
 if(typeof csrf.csrf!=="string"||!/^[a-f0-9]{64}$/.test(csrf.csrf))throw Error("Sessão indisponível.");
 const response=await fetch(backendConfig.apiBase+"/v1/vitrine/brand/logo",{method:"PUT",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"x-csrf-token":csrf.csrf,"content-type":file.type},body:file,signal:AbortSignal.timeout(45000)});
 const r=await response.json().catch(()=>null);
 if(!response.ok||!r?.ok||r.bytes!==file.size||!/^\/cf-api\/v1\/vitrine\/brand\/logo\?v=\d{13}$/.test(r.logo_url))throw Error("Não foi possível salvar a logo.");
 return r.logo_url as string;
}
export function refreshGlobalVitrineBrand(qc:QueryClient){
 for(const key of ["vitrine-brand","vitrine-global-brand","video-template-my-brand","cinematic-brand-list"])void qc.invalidateQueries({queryKey:[key]});
}
