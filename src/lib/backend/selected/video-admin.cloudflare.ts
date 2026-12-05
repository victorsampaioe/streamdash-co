import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,cloudflareForm} from "@/lib/backend/cloudflare-client";
import type {VideoAdminApi} from "@/lib/video-admin-contract";
export const nativeVideoLab=true;
function base(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");return backendConfig.apiBase;}
export function useVideoTemplateAdmin():VideoAdminApi{
 return {
 list:()=>cloudflareApi(base(),"/v1/vitrine/video-lab"),
 create:async(file,meta,progress)=>{
 if(file.size>16*1024*1024)throw Error("No ambiente de testes, o limite é 16 MB. A transferência resumível de arquivos maiores ainda será validada.");
 const f=new FormData();f.set("video",file,file.name);f.set("metadata",JSON.stringify(meta));progress(0);
 const result=await cloudflareForm<{created:boolean;id:string}>(base(),"/v1/vitrine/video-lab/create",f);
 if(result.created!==true||typeof result.id!=="string")throw Error("Envio não confirmado.");progress(1);return result;
 },
 toggle:(id,active)=>cloudflareApi(base(),"/v1/vitrine/video-lab/toggle",{method:"POST",body:{id,active}}),
 remove:id=>cloudflareApi(base(),"/v1/vitrine/video-lab/remove",{method:"POST",body:{id}})
 };
}
