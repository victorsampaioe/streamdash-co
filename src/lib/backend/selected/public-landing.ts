import {supabase} from "@/integrations/supabase/client";
export async function fetchResellerLanding(slug:string):Promise<unknown>{
 const {data,error}=await (supabase as any).rpc("get_reseller_page",{_slug:slug});
 if(error)throw error;
 return data??null;
}
