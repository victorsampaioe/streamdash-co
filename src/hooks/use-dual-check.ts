import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
export type DualSample={checkedAt:string;location:string;dnsStatus:string;dnsMs:number|null;tcpMs:number|null;httpStatus:number|null;httpMs:number|null;status:string;edgeStatus:string|null;edgeAt:string|null;comparison:string};
export type DualHistory={state:"available"|"stale"|"pending"|"paused";items:DualSample[]};
export function useDualCheck(serverId:string){
 return useQuery<DualHistory|null>({queryKey:["dual-check",serverId],queryFn:async()=>{
  const {data:{session}}=await supabase.auth.getSession();const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if(!session?.access_token||!key)return null;
  const r=await fetch("https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/history/dual?serverId="+encodeURIComponent(serverId),{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key},cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("Sonda complementar indisponível");
  const d=await r.json();if(!Array.isArray(d?.items))throw Error("Resposta inválida");return d as DualHistory;
 },staleTime:30000,refetchInterval:30000,retry:1});
}
export function freshDualSample(history:DualHistory|null|undefined){const s=history?.items[0];return history?.state==="available"&&s&&Date.now()-Date.parse(s.checkedAt)<=600000?s:null;}
export function dualDivergence(s:DualSample|null|undefined){return !!s&&s.edgeStatus==="down"&&s.edgeAt!==null&&Math.abs(Date.parse(s.edgeAt)-Date.parse(s.checkedAt))<=600000&&s.dnsStatus==="resolved"&&s.tcpMs!==null&&s.httpStatus!==null&&s.httpStatus>=200&&s.httpStatus<500;}
export function dualMetro(location:string){const code=(location||"").split("/").pop()?.toLowerCase()||"";if(/^lax\d+$/.test(code))return {city:"Los Angeles",latitude:34.05,longitude:-118.24};if(/^las\d+$/.test(code))return {city:"Las Vegas",latitude:36.17,longitude:-115.14};return null;}
