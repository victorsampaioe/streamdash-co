import {legacyBearerHeaders} from "@/lib/backend/legacy-session";

type Draft={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;regulation:string;status:"draft"|"published"|"cancelled"|"drawn";winner_display_name:string|null;created_at:string;cover_image:string;confirmed_count:number};
type OpenRaffle={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;cover_image:string;regulation:string;confirmed:number;confirmed_count:number};
type RaffleHistory={id:string;title:string;prize:string;description:string;cover_image:string;closes_at:string;draw_at:string;confirmed_count:number;winner_display_name:string|null;recorded_at:string|null;status:"cancelled"|"drawn"|"awaiting"|"empty"};
async function raffle<T>(action:string,data:unknown={}):Promise<T>{
 const headers=await legacyBearerHeaders();
 const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!headers.Authorization||!apikey)throw Error("Sessão indisponível. Entre novamente.");
 const response=await fetch("https://streammonitor-sorteios.victorsampaio133.workers.dev/v1/raffles",{method:"POST",headers:{...headers,apikey,"Content-Type":"application/json"},body:JSON.stringify({action,data}),signal:AbortSignal.timeout(45000),credentials:"omit",cache:"no-store",redirect:"error"});
 const result=await response.json().catch(()=>null);
 if(!response.ok||result===null)throw Error(typeof result?.error==="string"?result.error:"Não foi possível acessar o módulo de sorteios (HTTP "+response.status+").");
 return result as T;
}
export const getRaffleAdminAccess=()=>raffle<{admin:boolean}>("access");
export const listRaffleDrafts=()=>raffle<Draft[]>("drafts");
export const createRaffleDraft=(input:{data:{title:string;prize:string;description:string;opensAt:string;closesAt:string;drawAt:string;regulation:string;coverImage:string}})=>raffle<{id:string}>("create",input.data);
export const listOpenRaffles=()=>raffle<{eligible:boolean;campaigns:OpenRaffle[]}>("open");
export const confirmRafflePresence=(input:{data:{id:string;acceptRules:true}})=>raffle<{confirmed:boolean}>("confirm",input.data);
export const publishRaffle=(input:{data:{id:string}})=>raffle<{published:boolean}>("publish",input.data);
export const cancelRaffle=(input:{data:{id:string}})=>raffle<{cancelled:boolean}>("cancel",input.data);
export const listRaffleHistory=(input:{data:{page:number}})=>raffle<RaffleHistory[]>("history",input.data);
export const drawRaffle=(input:{data:{id:string}})=>raffle<{winner:string;alreadyDrawn:boolean}>("draw",input.data);
