import {supabase} from "@/integrations/supabase/client";
export const mcpConnectionAvailable=true;
export type ActivityRow={id:string;tool:string;outcome:string;detail:string|null;client_id:string|null;created_at:string};
export async function loadMcpActivity():Promise<ActivityRow[]>{
 const {data,error}=await supabase.auth.getUser();
 if(error||!data.user)throw Error("Não autenticado.");
 const result=await (supabase as any).from("mcp_activity_log").select("id,tool,outcome,detail,client_id,created_at").eq("user_id",data.user.id).order("created_at",{ascending:false}).limit(50);
 if(result.error)throw Error("Histórico indisponível.");
 return result.data??[];
}
