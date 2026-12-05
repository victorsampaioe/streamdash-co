import {redirect} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
import {isAdminMaster} from "@/lib/permissions";
export async function requireRadarAdmin(){
    const {data:{user},error} = await supabase.auth.getUser();
    if(error || !user) throw redirect({to:"/auth"});
    if(!isAdminMaster(user.email)){
      const result=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
      if(result.error || result.data !== true) throw redirect({to:"/app"});
    }
}
export async function fetchAdminRadar():Promise<unknown>{
      const {data:{session},error}=await supabase.auth.getSession();
      const jwt=session?.access_token;
      const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if(error || !jwt || !key)throw new Error("Faça login novamente como administrador.");
      const res=await fetch("https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/admin/radar",{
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

 return res.json();
}
