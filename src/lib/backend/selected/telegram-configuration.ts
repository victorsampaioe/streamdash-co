import {supabase} from "@/integrations/supabase/client";
export async function loadTelegramConfiguration(){
 const {data,error}=await supabase.from("alert_channels").select("target,enabled").eq("kind","telegram");
 if(error)throw error;
 const rows=data??[];
 return {registered:rows.length>0,valid:rows.some(c=>{
  const id=String(c.target??"").trim().split(":").at(-1)??"";
  return c.enabled&&/^-?\d{5,20}$/.test(id);
 })};
}
