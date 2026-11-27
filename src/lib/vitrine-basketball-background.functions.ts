import {createServerFn} from "@tanstack/react-start";
import {getRequest} from "@tanstack/react-start/server";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {requirePaidFeature} from "@/lib/premium-feature-access";

const endpoint="https://streammonitor-football-broadcast.victorsampaio133.workers.dev/basketball-background";
function headers(){
 const authorization=getRequest()?.headers.get("authorization")||"";
 const apikey=process.env.SUPABASE_PUBLISHABLE_KEY||"";
 if(!authorization.startsWith("Bearer ")||!apikey)throw Error("Sessão indisponível.");
 return {authorization,apikey,"content-type":"application/json"};
}
export const getBasketballBackground=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 await requirePaidFeature(context);
 const r=await fetch(endpoint,{headers:headers(),cache:"no-store",signal:AbortSignal.timeout(18000)});
 if(!r.ok)throw Error("Não foi possível consultar o fundo oficial.");
 return await r.json() as {background:string|null;isAdmin:boolean};
});
export const saveBasketballBackground=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((x:unknown)=>z.object({background:z.string().max(1400000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)}).parse(x)).handler(async({context,data})=>{
 await requirePaidFeature(context);
 const {data:admin,error}=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(error||admin!==true)throw Error("Acesso exclusivo do administrador.");
 const r=await fetch(endpoint,{method:"PUT",headers:headers(),body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("Não foi possível salvar o fundo oficial. Confira o JPEG.");
 return {ok:true};
});
