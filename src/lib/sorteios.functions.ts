import {createServerFn} from "@tanstack/react-start";
import {getRequest} from "@tanstack/react-start/server";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";

type Draft={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;regulation:string;status:"draft"|"published"|"cancelled"|"drawn";winner_display_name:string|null;created_at:string;cover_image:string;confirmed_count:number};
type OpenRaffle={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;cover_image:string;regulation:string;confirmed:number;confirmed_count:number};
type RaffleHistory={id:string;title:string;prize:string;description:string;cover_image:string;closes_at:string;draw_at:string;confirmed_count:number;winner_display_name:string|null;recorded_at:string|null;status:"cancelled"|"drawn"|"awaiting"|"empty"};
const worker="https://streammonitor-sorteios.victorsampaio133.workers.dev/v1/raffles";
async function raffle<T>(action:string,data:unknown={}):Promise<T>{
 const authorization=getRequest().headers.get("authorization");
 const apikey=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!authorization||!apikey)throw Error("Sessão indisponível. Entre novamente.");
 const response=await fetch(worker,{method:"POST",headers:{authorization,apikey,"Content-Type":"application/json"},body:JSON.stringify({action,data}),signal:AbortSignal.timeout(45000),redirect:"error"});
 const result=await response.json().catch(()=>null);
 if(!response.ok||result===null)throw Error(typeof result?.error==="string"?result.error:"Não foi possível acessar o módulo de sorteios.");
 return result as T;
}
const draftSchema=z.object({title:z.string().trim().min(3).max(120),prize:z.string().trim().min(3).max(200),description:z.string().trim().max(2000),opensAt:z.string().datetime(),closesAt:z.string().datetime(),drawAt:z.string().datetime(),regulation:z.string().trim().min(10).max(10000),coverImage:z.string().max(90000).refine(v=>v===""||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(v),"Capa inválida").default("")}).refine(d=>Date.parse(d.opensAt)<Date.parse(d.closesAt)&&Date.parse(d.closesAt)<=Date.parse(d.drawAt),{message:"Confira a ordem das datas."});
const campaignId=z.object({id:z.string().uuid()});
export const getRaffleAdminAccess=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(()=>raffle<{admin:boolean}>("access"));
export const listRaffleDrafts=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(()=>raffle<Draft[]>("drafts"));
export const createRaffleDraft=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>draftSchema.parse(input)).handler(({data})=>raffle<{id:string}>("create",data));
export const listOpenRaffles=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(()=>raffle<{eligible:boolean;campaigns:OpenRaffle[]}>("open"));
export const confirmRafflePresence=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({id:z.string().uuid(),acceptRules:z.literal(true)}).parse(input)).handler(({data})=>raffle<{confirmed:boolean}>("confirm",data));
export const publishRaffle=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>campaignId.parse(input)).handler(({data})=>raffle<{published:boolean}>("publish",data));
export const cancelRaffle=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>campaignId.parse(input)).handler(({data})=>raffle<{cancelled:boolean}>("cancel",data));
export const listRaffleHistory=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({page:z.number().int().min(0).max(1000)}).parse(input)).handler(({data})=>raffle<RaffleHistory[]>("history",data));
export const drawRaffle=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>campaignId.parse(input)).handler(({data})=>raffle<{winner:string;alreadyDrawn:boolean}>("draw",data));
