import {supabase} from "@/integrations/supabase/client";
export async function loadRanking<T>(kind:"iptv"|"stability"):Promise<T[]>{
 const {data,error}=kind==="iptv"?await supabase.rpc("get_iptv_ranking",{_limit:100}):await supabase.rpc("get_stability_ranking",{_limit:10});
 if(error)throw error;
 return (data??[]) as T[];
}
