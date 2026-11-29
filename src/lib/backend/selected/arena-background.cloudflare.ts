import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
const endpointFor=(sport:"basketball"|"ufc"|"football-arena")=>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 return backendConfig.apiBase+"/v1/vitrine/background/"+sport;
};
const maxBytes=15*1024*1024;
async function authHeaders(write=false):Promise<Record<string,string>>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 if(!write)return {};
 const r=await cloudflareApi<{csrf:string}>(backendConfig.apiBase,"/auth/csrf");
 if(typeof r.csrf!=="string"||!/^[a-f0-9]{64}$/.test(r.csrf))throw Error("Sessão indisponível.");
 return {"X-CSRF-Token":r.csrf};
}
export async function readArenaBackground(sport:"basketball"|"ufc"|"football-arena"="basketball"){
 const endpoint=endpointFor(sport);
 const headers=await authHeaders();
 const res=await fetch(endpoint,{headers,credentials:"same-origin",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw Error("Não foi possível consultar o fundo oficial.");
 const meta=await res.json() as {available:boolean;isAdmin:boolean;bytes:number;updatedAt:string|null};
 let background:Blob|null=null;
 if(meta.available){
  const img=await fetch(endpoint+"?image=1",{headers,credentials:"same-origin",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(90000)});
  if(!img.ok)throw Error("Não foi possível carregar o fundo.");
  background=await img.blob();
  if(background.size>maxBytes||!["image/jpeg","image/png","image/webp"].includes(background.type))throw Error("Fundo inválido.");
 }
 return {...meta,background};
}
export async function saveArenaBackground(file:File,sport:"basketball"|"ufc"|"football-arena"="basketball"){
 const endpoint=endpointFor(sport);
 if(file.size<32||file.size>maxBytes)throw Error("Selecione uma imagem de até 15 MB.");
 const signature=new Uint8Array(await file.slice(0,16).arrayBuffer());
 const str=(a:number,b:number)=>String.fromCharCode(...signature.subarray(a,b));
 const type=signature[0]===255&&signature[1]===216&&signature[2]===255?"image/jpeg":[137,80,78,71,13,10,26,10].every((n,i)=>signature[i]===n)&&str(12,16)==="IHDR"?"image/png":str(0,4)==="RIFF"&&str(8,12)==="WEBP"?"image/webp":null;
 if(!type)throw Error("Formato não suportado. Use JPG, PNG ou WebP.");
 const original=file.slice(0,file.size,type);
 const url=URL.createObjectURL(original);
 try{
  const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Imagem inválida."));img.src=url;});
  if(img.naturalWidth<500||img.naturalHeight<500)throw Error("Use uma imagem de pelo menos 500 × 500 pixels.");
  if(img.naturalWidth*img.naturalHeight>40000000)throw Error("Imagem muito grande em pixels; use até 40 megapixels.");
 }finally{URL.revokeObjectURL(url);}
 const headers=await authHeaders(true);
 const response=await fetch(endpoint,{method:"PUT",credentials:"same-origin",redirect:"error",headers:{...headers,"content-type":type},body:original,signal:AbortSignal.timeout(120000)});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.ok||result.bytes!==file.size)throw Error(response.status===403?"Acesso exclusivo do administrador.":response.status===413?"Imagem acima de 15 MB.":"Não foi possível salvar o fundo oficial. Tente novamente.");
 return result;
}
