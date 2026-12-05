import {supabase} from "@/integrations/supabase/client";
import {useServerFn} from "@tanstack/react-start";
import {evaluateMyAchievements} from "@/lib/achievements.functions";
export const achievementsReadOnly=false;
export async function loadAchievements(){
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user)throw Error("Entre na sua conta.");
 const [catalog,unlocked]=await Promise.all([supabase.from("achievements").select("code,emoji,title,description").order("code"),supabase.from("user_achievements").select("achievement_code,unlocked_at,server_id").eq("user_id",user.id)]);
 if(catalog.error||unlocked.error)throw Error("Não foi possível consultar suas conquistas.");
 return {catalog:catalog.data??[],unlocked:unlocked.data??[]};
}
export const useEvaluateAchievements=()=>useServerFn(evaluateMyAchievements);
