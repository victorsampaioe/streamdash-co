import {supabase} from "@/integrations/supabase/client";
import {useServerFn} from "@tanstack/react-start";
import {runVisualAudit,saveVisualAuditBrowserProbe} from "@/lib/visual-audit.functions";
export const visualAuditStorage="Capturas privadas no Lovable Cloud.";
export async function loadVisualAudit(){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)throw Error("Entre na sua conta.");
 const {data:roles,error:roleErr}=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
 if(roleErr||roles!==true)throw Error("Área exclusiva para administradores.");
 const {data,error}=await supabase.from("visual_audit_checks").select("id,label,target_url,status,http_status,duration_ms,screenshot_storage_path,checked_at,diagnostic,probe_mode").eq("owner_id",user.id).order("checked_at",{ascending:false}).limit(75);
 if(error)throw error;return (data??[]).map(r=>({...r,legacy_capture:0}));
}
export function useRunVisualAudit(){return useServerFn(runVisualAudit);}
export function useSaveVisualAuditProbe(){return useServerFn(saveVisualAuditBrowserProbe);}
export async function openVisualAuditCapture(path:string){
 const {data,error}=await supabase.storage.from("stream-evidence").createSignedUrl(path,120);
 if(error||!data?.signedUrl)throw Error("Captura indisponível.");
 window.open(data.signedUrl,"_blank","noopener,noreferrer");
}
