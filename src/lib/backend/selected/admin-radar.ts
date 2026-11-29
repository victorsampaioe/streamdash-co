import { supabase } from "@/integrations/supabase/client";
import { isAdminMaster } from "@/lib/permissions";
export async function getAdminRadarAccess():Promise<"anonymous"|"forbidden"|"allowed">{
    const {data:{user},error} = await supabase.auth.getUser();
    if(error || !user) return "anonymous";
    if(!isAdminMaster(user.email)){
      const result=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
      if(result.error || result.data !== true) return "forbidden";
    }
 return "allowed";
}
const RADAR_ADMIN_API="https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/admin/radar";
export async function loadAdminRadar<T>():Promise<T>{
      const {data:{session},error}=await supabase.auth.getSession();
      const jwt=session?.access_token;
      const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if(error || !jwt || !key)throw new Error("Faça login novamente como administrador.");
      const res=await fetch(RADAR_ADMIN_API,{
        method:"GET",
        headers:{Authorization:"Bearer "+jwt,"x-sm-public-key":key,Accept:"application/json"},
        cache:"no-store",
        signal:AbortSignal.timeout(12000),
      });
      if(!res.ok){
        if(res.status===403)throw new Error("Acesso restrito aos administradores.");
        if(res.status===401)throw new Error("Sessão expirada. Entre novamente.");
        throw new Error("Radar temporariamente indisponível. Tente atualizar.");
      }
      const payload:unknown=await res.json();
      if(!payload || typeof payload!=="object" || !("verifiedOwnership" in payload) ||
        payload.verifiedOwnership!==true || !("servers" in payload) ||
        !Array.isArray(payload.servers))
        throw new Error("O servidor não confirmou acesso à prévia administrativa.");
      return payload as T;
}
