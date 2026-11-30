import {supabase} from "@/integrations/supabase/client";
import {GlobalCheckMap} from "@/components/global-check-map";
export async function loadPublicServerStatus(slug:string){
 const [status,history]=await Promise.all([(supabase as any).rpc("get_public_status_v2",{_slug:slug}),supabase.rpc("get_public_checks",{_slug:slug,_limit:60})]);
 if(status.error)throw status.error;
 if(history.error)throw history.error;
 return {server:status.data?.[0]??null,checks:history.data??[]};
}
export function PublicStatusDetails({serverId}:{serverId:string}){return <GlobalCheckMap serverId={serverId}/>;}
