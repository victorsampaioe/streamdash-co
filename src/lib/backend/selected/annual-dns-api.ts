import {supabase} from "@/integrations/supabase/client";
const BASE="https://pagamentos.streammonitor.site";
export async function annualApi<T>(path:string,body?:unknown):Promise<T>{
 const {data:{session}}=await supabase.auth.getSession();const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key)throw Error("Entre na sua conta.");
 const res=await fetch(BASE+"/v1/annual/"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key,...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",signal:AbortSignal.timeout(25000)});
 const data=await res.json().catch(()=>null);if(!res.ok)throw Error(data?.error||"Não foi possível consultar a compra.");return data;
}
