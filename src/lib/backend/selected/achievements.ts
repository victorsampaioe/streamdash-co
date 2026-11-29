import {supabase} from "@/integrations/supabase/client";
import {useServerFn} from "@tanstack/react-start";
import {evaluateMyAchievements} from "@/lib/achievements.functions";
export const achievementPreview=false;
export async function loadAchievementCatalog<T>():Promise<T[]>{
 const {data,error}=await supabase.from("achievements").select("*").order("code");
 if(error)throw error;return (data??[]) as T[];
}
export async function loadUnlockedAchievements<T>():Promise<T[]>{
 const {data,error}=await supabase.from("user_achievements").select("achievement_code, unlocked_at, server_id");
 if(error)throw error;return (data??[]) as T[];
}
export function useEvaluateAchievements(){
 const fn=useServerFn(evaluateMyAchievements);
 return async()=>{const r=await fn();return {granted:r.granted,preview:false,eligibleCount:0}};
}
