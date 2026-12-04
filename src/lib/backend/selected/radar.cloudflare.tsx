import {RadarBrasil} from "@/components/radar/radar-brasil";
import {useQuery} from "@tanstack/react-query";
import {RadarBloqueiosDashboard,type RadarView} from "@/components/radar/radar-bloqueios-dashboard";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError} from "@/lib/backend/cloudflare-client";
export default function ResellerRadar(){
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["native-radar-mine",base],queryFn:async()=>{
 if(!base)throw Error("Backend unavailable");
 const a=await cloudflareApi<RadarView&{ok:boolean;mode:string}>(base,"/v1/radar/mine");
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||a.verifiedOwnership!==true||!Array.isArray(a.servers)||a.servers.length>400||a.servers.some(r=>typeof r.id!=="string"||typeof r.name!=="string"||typeof r.host!=="string"||!["unknown","normal","possible","confirmed","risk","normalized"].includes(r.status)||!["low","medium","high"].includes(r.confidence)||!Array.isArray(r.regions)||!Array.isArray(r.history)))throw new CloudflareApiError(502,"invalid_radar_payload");
 return a;
 },staleTime:60000,retry:false,refetchInterval:180000});
 return <div className="space-y-4"><RadarBrasil/><p className="text-sm text-muted-foreground">Consulta das suas DNS pela Cloudflare. Histórico de transições e regiões ainda não foram migrados. Falha de conexão isolada não comprova bloqueio.</p><RadarBloqueiosDashboard snapshot={q.isSuccess?q.data:null} loading={q.isFetching} onRefresh={()=>void q.refetch()}/>{q.isError&&<p role="alert">{q.error instanceof CloudflareApiError&&q.error.status===403?"Consulta disponível para assinantes ativos ou revendedores com créditos.":"Não foi possível confirmar as análises e permissões do Radar."}</p>}</div>;
}
