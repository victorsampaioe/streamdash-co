import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
import type {Artwork} from "./vitrine-studio";
export const nativeStudio=true;
type Row={id:string;title:string;format:string;storage_path:string|null;created_at:string;legacy_pending:number};
function base(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");return backendConfig.apiBase;}
export async function loadStudioHistory(owner:string){
 const session=await fetchCloudflareSession(base());if(!session||session.user.id!==owner)throw Error("Sessão alterada.");
 const r=await cloudflareApi<{ok:boolean;rows:Row[]}>(base(),"/v1/vitrine/studio/history");
 if(!r.ok||!Array.isArray(r.rows)||r.rows.length>30)throw Error("Histórico indisponível.");
 return r.rows;
}
export async function loadStudioQuota(owner:string,_day:string){
 const session=await fetchCloudflareSession(base());if(!session||session.user.id!==owner)throw Error("Sessão alterada.");
 const r=await cloudflareApi<{ok:boolean;used:number;unlimited:boolean}>(base(),"/v1/vitrine/studio/quota");
 if(!r.ok||!Number.isInteger(r.used)||r.used<0||r.used>5)throw Error("Cota indisponível.");
 return r.used;
}
export async function openStudioArtwork(id:string){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw Error("Arte indisponível.");
 window.open(base()+"/v1/vitrine/studio/download?id="+id,"_blank","noopener,noreferrer");
}
export async function generateStudioArtwork(body:Record<string,unknown>){
 const r=await cloudflareApi<{image?:string;error?:string}>(base(),"/v1/vitrine/studio/generate",{method:"POST",body});
 if(!r.image)throw Error(r.error||"Não foi possível gerar esta arte.");
 return r.image;
}
export async function saveStudioBrand(payload:{owner_id:string;brand_name:string;logo_url:string|null;whatsapp:string|null;primary_color:string;updated_at:string}){
 const session=await fetchCloudflareSession(base());if(!session||session.user.id!==payload.owner_id)throw Error("Sessão alterada.");
 const r=await cloudflareApi<{ok:boolean}>(base(),"/v1/vitrine/studio/brand",{method:"POST",body:{brand_name:payload.brand_name,logo_url:payload.logo_url||"",whatsapp:payload.whatsapp||"",primary_color:payload.primary_color}});
 if(!r.ok)throw Error("Identidade não salva.");
}
export async function storeStudioArtwork(art:Artwork){
 const session=await fetchCloudflareSession(base());if(!session||session.user.id!==art.ownerId)throw Error("Sessão alterada.");
 if(art.image.size>12*1024*1024)throw Error("PNG maior que o limite do Cloud (12 MB).");
 const csrf=await cloudflareApi<{csrf:string}>(base(),"/auth/csrf");
 if(!/^[a-f0-9]{64}$/.test(csrf.csrf))throw Error("Sessão indisponível.");
 const form=new FormData();
 form.append("meta",JSON.stringify({recordId:art.recordId,mediaType:art.mediaType,template:art.template,format:art.format,title:art.title,items:art.items,caption:art.caption}));
 form.append("image",art.image,"art.png");
 const response=await fetch(base()+"/v1/vitrine/studio/art",{method:"PUT",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"x-csrf-token":csrf.csrf},body:form,signal:AbortSignal.timeout(90000)});
 const r=await response.json().catch(()=>null);
 if(!response.ok||!r?.ok||r.id!==art.recordId||r.bytes!==art.image.size)throw Error(r?.error||"Não foi possível salvar a arte.");
}
