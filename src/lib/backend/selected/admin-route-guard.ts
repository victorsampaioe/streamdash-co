import {redirect} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
import {isAdminMaster} from "@/lib/permissions";
export async function requireAdminRoute(){
    const {data:{user},error} = await supabase.auth.getUser();
    if(error || !user) throw redirect({to:"/auth"});
    if(!isAdminMaster(user.email)){
      const result=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
      if(result.error || result.data !== true) throw redirect({to:"/app"});
    }
}
