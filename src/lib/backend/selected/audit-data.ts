import {supabase} from "@/integrations/supabase/client";
import {useServerFn} from "@tanstack/react-start";
import {runVisualAudit,saveVisualAuditBrowserProbe} from "@/lib/visual-audit.functions";
import {toast} from "sonner";
import type {AuditApi} from "@/lib/audit-contract";
export const nativeAuditLab=false;
export function useAuditApi():AuditApi{
 const run=useServerFn(runVisualAudit),saveBrowserProbe=useServerFn(saveVisualAuditBrowserProbe);
 return {run,saveBrowserProbe,list:async()=>{
    const {data:{user}}=await supabase.auth.getUser();
    if(!user)throw new Error("Entre na sua conta.");
    const {data:roles,error:roleErr}=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
    if(roleErr||roles!==true)throw new Error("Área exclusiva para administradores.");
    const {data,error}=await supabase.from("visual_audit_checks")
      .select("id,label,target_url,status,http_status,duration_ms,screenshot_storage_path,checked_at,diagnostic,probe_mode")
      .eq("owner_id",user.id).order("checked_at",{ascending:false}).limit(75);
    if(error)throw error;
    return data??[];
 },open:async(path)=>{
    const {data,error}=await supabase.storage.from("stream-evidence").createSignedUrl(path,120);
    if(error||!data?.signedUrl){toast.error("Captura indisponível.");return;}
    window.open(data.signedUrl,"_blank","noopener,noreferrer");
 }};
}
