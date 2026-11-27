import {supabase} from "@/integrations/supabase/client";
import type {QueryClient} from "@tanstack/react-query";

const endpoint="https://streammonitor-football-broadcast.victorsampaio133.workers.dev/brand-logo";
export async function saveGlobalVitrineLogo(file:File,expectedOwner?:string){
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user||expectedOwner&&expectedOwner!==user.id)throw Error("Sessão inválida. Entre novamente.");
 const {data:{session}}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key||session.user.id!==user.id)throw Error("Sessão indisponível.");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size<32||file.size>3*1024*1024)throw Error("Envie PNG, JPG ou WebP de até 3 MB.");
 const objectUrl=URL.createObjectURL(file);
 try{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Imagem inválida."));img.src=objectUrl;});if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>16000000)throw Error("Logo inválida ou muito grande.");}finally{URL.revokeObjectURL(objectUrl);}
 const response=await fetch(endpoint,{method:"PUT",headers:{authorization:"Bearer "+session.access_token,apikey:key,"content-type":file.type},body:file,signal:AbortSignal.timeout(45000)});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.ok||result.bytes!==file.size||!/^\/brand-logo\/[a-f0-9]{64}\?v=\d+$/.test(result.path))throw Error("Não foi possível armazenar a logo. Verifique sua assinatura e tente novamente.");
 const logo=endpoint.replace(/\/brand-logo$/,"")+result.path;
 // Partial update preserves the other identity fields; owner is enforced by RLS.
 const {error:saveError}=await supabase.from("promo_brand_settings" as any).upsert({owner_id:user.id,logo_url:logo,updated_at:new Date().toISOString()},{onConflict:"owner_id",defaultToNull:false});
 if(saveError)throw Error("Logo enviada, mas não foi possível salvar o padrão da conta. Tente novamente.");
 return logo;
}
export function refreshGlobalVitrineBrand(qc:QueryClient){
 for(const key of ["vitrine-brand","vitrine-global-brand","video-template-my-brand","cinematic-brand-list"])void qc.invalidateQueries({queryKey:[key]});
}
