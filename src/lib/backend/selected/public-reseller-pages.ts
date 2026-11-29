import {supabase} from "@/integrations/supabase/client";
// Existing production behavior is retained until the verified Cloudflare cutover.
export async function loadPublicResellerPage<T>(kind:"site"|"status",slug:string):Promise<T|null>{
 const rpc=kind==="site"?"get_reseller_page":"get_public_reseller_status";
 const {data,error}=await (supabase as any).rpc(rpc,{_slug:slug});
 if(error)throw error;
 return data as T|null;
}
