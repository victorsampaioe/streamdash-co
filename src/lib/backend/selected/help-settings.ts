import {supabase} from "@/integrations/supabase/client";
import type {HelpForm,HelpAccount,ServerInfo} from "@/lib/help-settings-contract";
export const helpSettingsReadOnly=false;
export async function loadHelpSettings():Promise<HelpAccount>{
      const {data:{user},error}=await supabase.auth.getUser();
      if(error||!user)throw new Error("Faça login para configurar a central.");
      const [help,legacy,servers,allowed]=await Promise.all([
        (supabase as any).from("reseller_help_settings").select("*").eq("owner_id",user.id).maybeSingle(),
        (supabase as any).from("reseller_pages").select("slug,display_name,tagline,logo_url,whatsapp").eq("owner_id",user.id).maybeSingle(),
        supabase.from("servers").select("id,name").eq("owner_id",user.id).order("name"),
        (supabase as any).from("reseller_help_servers").select("server_id").eq("owner_id",user.id)
      ]);
      for(const r of [help,legacy,servers,allowed])if(r.error)throw r.error;
      return {
        userId:user.id,
        settings:help.data as HelpForm|null,
        legacy:legacy.data as Partial<HelpForm>|null,
        servers:(servers.data??[]) as ServerInfo[],
        selected:(allowed.data??[]).map((row:{server_id:string})=>row.server_id) as string[],
      };
}
export async function saveHelpSettings(account:HelpAccount,form:HelpForm,selected:string[],slug:string,name:string):Promise<void>{
      const {error:settingsError}=await (supabase as any).from("reseller_help_settings").upsert({
        owner_id:account.userId,slug,display_name:name,
        tagline:form.tagline.trim().slice(0,160)||"Central de Ajuda",
        logo_url:form.logo_url.trim()||null,whatsapp:form.whatsapp.replace(/\D/g,"")||null,
        enabled:form.enabled,updated_at:new Date().toISOString()
      },{onConflict:"owner_id"});
      if(settingsError)throw new Error(settingsError.code==="23505"?"Esse link já está em uso por outra revenda.":settingsError.message);
      const previous=new Set(account.selected);
      const next=new Set(selected);
      const inserts=selected.filter(id=>!previous.has(id));
      const removals=account.selected.filter(id=>!next.has(id));
      if(inserts.length){
        const {error}=await (supabase as any).from("reseller_help_servers").insert(inserts.map(server_id=>({owner_id:account.userId,server_id})));
        if(error)throw error;
      }
      if(removals.length){
        const {error}=await (supabase as any).from("reseller_help_servers").delete().eq("owner_id",account.userId).in("server_id",removals);
        if(error)throw error;
      }
}
