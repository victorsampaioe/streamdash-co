import {RadarBrasil} from "@/components/radar/radar-brasil";
import {CloudflareApiError} from "@/lib/backend/cloudflare-client";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { ShieldCheck, Info, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RadarBloqueiosDashboard, type RadarView } from "@/components/radar/radar-bloqueios-dashboard";

const RADAR_URL="https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/radar/mine";


async function fetchBrasil(){
 const {data:{session},error}=await supabase.auth.getSession();
 const jwt=session?.access_token,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(error||!jwt||!key)throw new CloudflareApiError(401,"authentication_required");
 const res=await fetch("https://streammonitor-radar-brasil.victorsampaio133.workers.dev/api/radar-brasil",{headers:{Authorization:"Bearer "+jwt,"x-sm-public-key":key,Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(16000)});
 if(!res.ok)throw new CloudflareApiError(res.status,"radar_unavailable");
 return res.json();
}
export default function ResellerRadar(){
  const query=useQuery<RadarView>({
    queryKey:["tenant-radar-bloqueios-v1"],
    queryFn:async()=>{
      const {data:{session},error}=await supabase.auth.getSession();
      const jwt=session?.access_token;
      const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if(error || !jwt || !key)throw new Error("Entre novamente para consultar suas DNS.");
      const res=await fetch(RADAR_URL,{
        method:"GET",
        headers:{Authorization:"Bearer "+jwt,"x-sm-public-key":key,Accept:"application/json"},
        cache:"no-store",signal:AbortSignal.timeout(16000),
      });
      if(res.status===401)throw new Error("Sua sessão expirou. Entre novamente.");
      if(res.status===403)throw new Error("Esta consulta exige uma assinatura ativa ou créditos de revenda.");
      if(res.status===404)throw new Error("Radar em atualização. O acesso será habilitado após a verificação.");
      if(!res.ok)throw new Error("Não foi possível consultar o Radar agora. Tente novamente.");
      const data:unknown=await res.json();
      if(!data || typeof data!=="object" || !("verifiedOwnership" in data) ||
          data.verifiedOwnership!==true || !("servers" in data) || !Array.isArray(data.servers) ||
          data.servers.length>400)
        throw new Error("A verificação de acesso às suas DNS não pôde ser concluída.");
      return data as RadarView;
    },
    staleTime:90_000,refetchInterval:180_000,retry:1,refetchOnWindowFocus:false,
  });
  const refresh=useCallback(()=>{void query.refetch();},[query.refetch]);
  return <div className="space-y-5">
    <RadarBrasil fetchSnapshot={fetchBrasil}/>
    <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-blue-300">
        <ShieldCheck className="h-5 w-5"/> Radar Inteligente DNS — Suas DNS
      </div>
      <p className="mt-2 text-sm text-slate-300">
        Consulte sinais de instabilidade, possíveis restrições e normalização dos seus
        servidores. Você só visualiza as DNS cadastradas na sua própria conta.
        Falha de conexão isolada não comprova bloqueio.
      </p>
    </div>
    <RadarBloqueiosDashboard snapshot={query.data??null} loading={query.isFetching} onRefresh={refresh}/>
    {query.isLoading&&<p className="text-sm text-muted-foreground">Conferindo suas permissões e DNS...</p>}
    {query.isError&&<div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
      <Info className="mr-2 inline-block h-4 w-4"/>
      {query.error instanceof Error?query.error.message:"Radar temporariamente indisponível."}
      <button type="button" className="ml-3 inline-flex items-center gap-1 underline"
        onClick={refresh}><RefreshCw size={14}/>Tentar novamente</button>
    </div>}
  </div>;
}
