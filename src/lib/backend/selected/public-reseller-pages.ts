import {supabase} from "@/integrations/supabase/client";
// Existing production behavior is retained until the verified Cloudflare cutover.
export async function loadPublicResellerPage<T>(kind:"site"|"status"|"help",slug:string):Promise<T|null>{
 const rpc=kind==="site"?"get_reseller_page":kind==="status"?"get_public_reseller_status":"get_public_reseller_help";
 const {data,error}=await (supabase as any).rpc(rpc,{_slug:slug});
 if(error)throw error;
 return data as T|null;
}

export async function loadPublicHelpResolutions(slug:string,serverId:string,symptom:string):Promise<{solution:string;outcome:string}[]>{
 const {data,error}=await (supabase as any).rpc("get_public_help_resolutions",{_slug:slug,_server_id:serverId,_error_kind:symptom});
 if(error)throw error;
 return Array.isArray(data)?data:[];
}
