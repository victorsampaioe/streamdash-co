import {supabase} from "@/integrations/supabase/client";
export type VitrineSession={userId:string;email:string|null;headers:{authorization:string;apikey:string}};
/** Legacy: bearer + publishable key for the existing vitrine Workers. */
export async function vitrineSession():Promise<VitrineSession>{
 const {data:{session},error}=await supabase.auth.getSession();const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(error||!session?.access_token||!apikey)throw Error("Sessão indisponível. Entre novamente.");
 return {userId:session.user.id,email:session.user.email??null,headers:{authorization:"Bearer "+session.access_token,apikey}};
}
/** Server-verified user id (not the cached session). */
export async function verifiedUserId():Promise<string>{
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user)throw Error("Sessão inválida. Entre novamente.");
 return user.id;
}
export async function saveOwnBrandLogo(ownerId:string,logo:string){
 // Partial update preserves the other identity fields; owner is enforced by RLS.
 const {error}=await supabase.from("promo_brand_settings" as any).upsert({owner_id:ownerId,logo_url:logo,updated_at:new Date().toISOString()},{onConflict:"owner_id",defaultToNull:false});
 if(error)throw Error("Logo enviada, mas não foi possível salvar o padrão da conta. Tente novamente.");
}
export async function saveOwnBrandWhatsapp(ownerId:string,whatsapp:string|null){
 // Partial update keeps the logo and other identity fields; owner is enforced by RLS.
 const {error}=await supabase.from("promo_brand_settings" as any).upsert({owner_id:ownerId,whatsapp,updated_at:new Date().toISOString()},{onConflict:"owner_id",defaultToNull:false});
 if(error)throw Error("Não foi possível salvar o WhatsApp padrão. Tente novamente.");
}
export async function uploadVitrineBrandLogo(file:File,ownerId:string):Promise<string>{
 const session=await vitrineSession();if(session.userId!==ownerId)throw Error("Sessão indisponível.");
 const endpoint="https://streammonitor-football-broadcast.victorsampaio133.workers.dev/brand-logo";
 const response=await fetch(endpoint,{method:"PUT",headers:{...session.headers,"content-type":file.type},body:file,signal:AbortSignal.timeout(45000)});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.ok||result.bytes!==file.size||!/^\/brand-logo\/[a-f0-9]{64}\?v=\d+$/.test(result.path))throw Error("Não foi possível armazenar a logo. Verifique sua assinatura e tente novamente.");
 const logo=endpoint.replace(/\/brand-logo$/,"")+result.path;await saveOwnBrandLogo(ownerId,logo);return logo;
}
