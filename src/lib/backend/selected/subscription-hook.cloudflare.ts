import {useQuery} from "@tanstack/react-query";
import {backendConfig} from "@/lib/backend/mode";
import {fetchNativeSubscriptionAccess} from "@/lib/backend/native-subscription-access";
export type {Subscription,SubscriptionInfo} from "./subscription-hook";
const plans:Record<string,string>={trial:"Teste Gratuito",monthly:"Mensal",quarterly:"Trimestral",yearly:"Anual",reseller:"Revendedor",basic:"Básico"};
const statuses:Record<string,string>={trial:"Teste Gratuito",active:"Ativa",expired:"Expirada",cancelled:"Cancelada"};
export const planLabel=(p:string)=>plans[p]??p;
export const statusLabel=(s:string)=>statuses[s]??s;
export function useSubscription(){
 return useQuery({queryKey:["native-subscription-access",backendConfig.apiBase],queryFn:()=>{
  if(!backendConfig.apiBase)throw Error("Backend unavailable");
  return fetchNativeSubscriptionAccess(backendConfig.apiBase);
 },staleTime:30000,retry:1,refetchOnWindowFocus:true});
}
