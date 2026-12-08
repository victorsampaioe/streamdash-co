import {verifiedUserId,uploadVitrineBrandLogo,saveOwnBrandWhatsapp} from "@/lib/backend/selected/vitrine-session";
import type {QueryClient} from "@tanstack/react-query";

export async function saveGlobalVitrineLogo(file:File,expectedOwner?:string){
 const userId=await verifiedUserId();
 if(expectedOwner&&expectedOwner!==userId)throw Error("Sessão inválida. Entre novamente.");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size<32||file.size>3*1024*1024)throw Error("Envie PNG, JPG ou WebP de até 3 MB.");
 const objectUrl=URL.createObjectURL(file);
 try{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Imagem inválida."));img.src=objectUrl;});if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>16000000)throw Error("Logo inválida ou muito grande.");}finally{URL.revokeObjectURL(objectUrl);}
 return uploadVitrineBrandLogo(file,userId);
}
/** Digits only, 10–13 (DDD + número, com ou sem 55). Empty clears the default. */
export function normalizeBrandWhatsapp(value:string):string|null|false{
 const digits=value.replace(/\D/g,"");
 if(!digits)return null;
 return digits.length>=10&&digits.length<=13?digits:false;
}
export async function saveGlobalVitrineWhatsapp(value:string,expectedOwner?:string){
 const userId=await verifiedUserId();
 if(expectedOwner&&expectedOwner!==userId)throw Error("Sessão inválida. Entre novamente.");
 const whatsapp=normalizeBrandWhatsapp(value);
 if(whatsapp===false)throw Error("Informe o WhatsApp com DDD, por exemplo: 85 99999-9999.");
 await saveOwnBrandWhatsapp(userId,whatsapp);
 return whatsapp;
}
export function refreshGlobalVitrineBrand(qc:QueryClient){
 for(const key of ["vitrine-brand","vitrine-global-brand","video-template-my-brand","cinematic-brand-list"])void qc.invalidateQueries({queryKey:[key]});
}
