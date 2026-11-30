import {supabase} from "@/integrations/supabase/client";
export const resellerEditorPilot=false;
export type HelpForm={slug:string;display_name:string;tagline:string;logo_url:string;whatsapp:string;enabled:boolean};
export type SiteForm={slug:string;display_name:string;tagline:string;intro:string|null;logo_url:string|null;primary_color:string;accent_color:string;whatsapp:string|null;telegram:string|null;show_servers:boolean;show_dns:boolean;show_novidades:boolean;published:boolean};
export type StatusSettings={owner_id:string;slug:string;display_name:string;description:string;is_public:boolean};
export type PublicServer={id:string;name:string;public_display_name:string|null;public_dns_label:string|null;show_on_reseller_page:boolean};
export type HelpAccount={userId:string;settings:HelpForm|null;legacy:Partial<HelpForm>|null;servers:{id:string;name:string}[];selected:string[]};
async function owner(){const {data:{user},error}=await supabase.auth.getUser();if(error||!user)throw Error("Faça login para editar.");return user.id;}
export async function loadHelpAccount():Promise<HelpAccount>{
 const userId=await owner();
 const [help,legacy,servers,allowed]=await Promise.all([(supabase as any).from("reseller_help_settings").select("*").eq("owner_id",userId).maybeSingle(),(supabase as any).from("reseller_pages").select("slug,display_name,tagline,logo_url,whatsapp").eq("owner_id",userId).maybeSingle(),supabase.from("servers").select("id,name").eq("owner_id",userId).order("name"),(supabase as any).from("reseller_help_servers").select("server_id").eq("owner_id",userId)]);
 for(const r of [help,legacy,servers,allowed])if(r.error)throw r.error;
 return {userId,settings:help.data,legacy:legacy.data,servers:servers.data??[],selected:(allowed.data??[]).map((x:{server_id:string})=>x.server_id)};
}
export async function saveHelpAccount(account:HelpAccount,form:HelpForm,selected:string[]){
 const userId=await owner();if(account.userId!==userId)throw Error("Sessão alterada.");
 const {error}=await (supabase as any).from("reseller_help_settings").upsert({...form,owner_id:userId,logo_url:form.logo_url||null,whatsapp:form.whatsapp||null,updated_at:new Date().toISOString()},{onConflict:"owner_id"});
 if(error)throw Error(error.code==="23505"?"Esse link já está em uso por outra revenda.":error.message);
 const inserts=selected.filter(id=>!account.selected.includes(id)),removals=account.selected.filter(id=>!selected.includes(id));
 if(inserts.length){const {error}=await (supabase as any).from("reseller_help_servers").insert(inserts.map(server_id=>({owner_id:userId,server_id})));if(error)throw error;}
 if(removals.length){const {error}=await (supabase as any).from("reseller_help_servers").delete().eq("owner_id",userId).in("server_id",removals);if(error)throw error;}
}
export async function loadSiteSettings():Promise<SiteForm|null>{const id=await owner();const {data,error}=await (supabase as any).from("reseller_pages").select("*").eq("owner_id",id).maybeSingle();if(error)throw error;return data;}
export async function saveSiteSettings(form:SiteForm){const id=await owner();const {error}=await (supabase as any).from("reseller_pages").upsert({...form,owner_id:id},{onConflict:"owner_id"});if(error)throw Error(error.code==="23505"?"Este endereço já está em uso.":error.message);}
export async function loadStatusSettings():Promise<StatusSettings|null>{const id=await owner();const {data,error}=await (supabase as any).from("reseller_status_pages").select("owner_id,slug,display_name,description,is_public").eq("owner_id",id).maybeSingle();if(error)throw error;return data;}
export async function saveStatusSettings(form:Omit<StatusSettings,"owner_id">){const id=await owner();const {error}=await (supabase as any).from("reseller_status_pages").upsert({...form,owner_id:id,updated_at:new Date().toISOString()},{onConflict:"owner_id"});if(error)throw Error(error.code==="23505"?"Este endereço já está em uso.":error.message);}
export async function loadPublicServers():Promise<PublicServer[]>{const id=await owner();const {data,error}=await (supabase as any).from("servers").select("id,name,public_display_name,public_dns_label,show_on_reseller_page").eq("owner_id",id).order("name");if(error)throw error;return data??[];}
export async function savePublicServers(ids:string[],patch:Record<string,unknown>){if(!ids.length)return;const id=await owner();const {data,error}=await (supabase as any).from("servers").update(patch).eq("owner_id",id).in("id",ids).select("id");if(error)throw error;if(data?.length!==ids.length)throw Error("Não foi possível salvar todos os servidores.");}
