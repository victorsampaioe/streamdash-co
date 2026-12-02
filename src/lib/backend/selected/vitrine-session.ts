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
