import {supabase} from "@/integrations/supabase/client";
import {isAdminMaster} from "@/lib/permissions";
export const shellBackendNative=false;
export async function fetchNavigationAdminAccess(){
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return false;
 if(isAdminMaster(user.email))return true;
 const {data,error}=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
 if(error)throw error;
 return data===true;
}
export async function fetchUserRoles(strict:boolean):Promise<string[]>{
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return [];
 const {data:rows,error}=await supabase.from("user_roles").select("role").eq("user_id",user.id);
 if(error&&strict)throw error;
 return (rows??[]).map(x=>x.role as string);
}
export async function fetchIsDesignerMaster(){
 const {data:{user},error}=await supabase.auth.getUser();
 return !error&&!!user&&isAdminMaster(user.email);
}
export async function fetchIsAppPartner(){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return false;
 const {data}=await supabase.from("app_partner_members" as any).select("partner_id").eq("user_id",user.id).limit(1);
 return !!data?.length;
}
export async function signOutBackend(){await supabase.auth.signOut();}
/** null = channel list unavailable on this backend. */
export async function fetchTelegramChannels():Promise<{target:string|null;enabled:boolean}[]|null>{
 const {data}=await supabase.from("alert_channels").select("target, enabled").eq("kind","telegram");
 return data??[];
}
export async function fetchHasAdminRole(userId:string){
 const {data,error}=await supabase.rpc("has_role",{_user_id:userId,_role:"admin"});
 if(error)throw error;return data===true;
}
