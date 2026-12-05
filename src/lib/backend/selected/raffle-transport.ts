import {legacyBearerHeaders} from "@/lib/backend/legacy-session";

export const rafflesReadOnly=false;
export async function raffle<T>(action:string,data:unknown={}):Promise<T>{
 const headers=await legacyBearerHeaders();
 const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!headers.Authorization||!apikey)throw Error("Sessão indisponível. Entre novamente.");
 const response=await fetch("https://streammonitor-sorteios.victorsampaio133.workers.dev/v1/raffles",{method:"POST",headers:{...headers,apikey,"Content-Type":"application/json"},body:JSON.stringify({action,data}),signal:AbortSignal.timeout(45000),credentials:"omit",cache:"no-store",redirect:"error"});
 const result=await response.json().catch(()=>null);
 if(!response.ok||result===null)throw Error(typeof result?.error==="string"?result.error:"Não foi possível acessar o módulo de sorteios (HTTP "+response.status+").");
 return result as T;
}
