import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
import type {VideoModel} from "@/lib/vitrine-video-models.functions";
export type {VideoModel};
export const nativeVideoModels=true;
function base(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");return backendConfig.apiBase;}
export function useVideoModels(){return async()=>cloudflareApi<{models:VideoModel[];is_admin:boolean;pending_count:number}>(base(),"/v1/video-models/list");}
export function useRegisterVideoModel(){return async({data}:{data:{title:string;description:string;path:string;seconds:number;width:number;height:number;bytes:number}})=>cloudflareApi<{id:string;created:boolean}>(base(),"/v1/video-models/register",{method:"POST",body:data});}
export function useUpdateVideoModel(){return async({data}:{data:{id:string;active:boolean}})=>cloudflareApi<{updated:boolean}>(base(),"/v1/video-models/toggle",{method:"POST",body:data});}
export function useRemoveVideoModel(){return async({data}:{data:{id:string}})=>cloudflareApi<{deleted:boolean}>(base(),"/v1/video-models/remove",{method:"POST",body:data});}
export function validateVideoTemplateFile(file:Pick<File,"name"|"size"|"type">){
 if(!/\.mp4$/i.test(file.name)||!["video/mp4","application/mp4",""].includes(file.type))throw Error("Envie somente vídeos MP4.");
 if(file.size<1024||file.size>100*1024*1024)throw Error("O vídeo deve ter até 100 MB.");
}
export async function uploadAdminVideoTemplate(file:File,onProgress:(fraction:number)=>void,signal?:AbortSignal):Promise<string>{
 validateVideoTemplateFile(file);
 const root=base(),chunkSize=6*1024*1024;
 const started=await cloudflareApi<{id:string;chunk_size:number}>(root,"/v1/video-models/start",{method:"POST",body:{bytes:file.size}});
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(started.id)||started.chunk_size!==chunkSize)throw Error("Upload indisponível.");
 const id=started.id;
 try{
  const {csrf}=await cloudflareApi<{csrf:string}>(root,"/auth/csrf");
  if(!/^[a-f0-9]{64}$/.test(csrf))throw Error("Sessão inválida.");
  for(let offset=0,part=1;offset<file.size;offset+=chunkSize,part++){
   const end=Math.min(file.size,offset+chunkSize);
   for(let attempt=0;;attempt++){
    if(signal?.aborted)throw Error("Upload cancelado.");
    try{
     const res=await fetch(root+"/v1/video-models/part?id="+id+"&part="+part,{method:"PUT",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"x-csrf-token":csrf,"content-type":"application/octet-stream"},body:file.slice(offset,end),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(75000)]):AbortSignal.timeout(75000)});
     if(!res.ok)throw Error("Falha no trecho do vídeo (HTTP "+res.status+").");
     const result=await res.json();if(!result.ok||result.part!==part)throw Error("Trecho não confirmado.");
     break;
    }catch(e){if(attempt>=2||signal?.aborted)throw e;}
   }
   onProgress(end/file.size);
  }
  const done=await cloudflareApi<{path:string}>(root,"/v1/video-models/finish",{method:"POST",body:{id}});
  if(done.path!=="templates/"+id+".mp4")throw Error("Arquivo não confirmado.");
  onProgress(1);return done.path;
 }catch(e){await cloudflareApi(root,"/v1/video-models/abort",{method:"POST",body:{id}}).catch(()=>{});throw e;}
}
