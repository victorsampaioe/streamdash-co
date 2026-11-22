import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, RefreshCw, ShieldAlert, Clock3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type ResellerStatus = "normal"|"unstable"|"regional"|"blocked"|"analysis";
type SafeRadarResult = {
  verifiedOwnership:true;
  record:{
    serverId:string;
    diagnosis:ResellerStatus;
    label:string;
    explanation:string;
    lastCheckedAt:string|null;
    evidenceType?:"documented"|"network_observation";
  };
  history:Array<{label:string;at:string|null}>;
};
const tone:Record<ResellerStatus,string> = {
  normal:"border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  unstable:"border-amber-500/30 bg-amber-500/10 text-amber-300",
  regional:"border-amber-500/30 bg-amber-500/10 text-amber-300",
  blocked:"border-rose-500/30 bg-rose-500/10 text-rose-300",
  analysis:"border-slate-500/30 bg-slate-500/10 text-slate-300",
};
function when(v:string|null){
  if(!v || !Number.isFinite(Date.parse(v)))return "Aguardando verificação";
  return new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(v));
}
async function getOwnedRadar(serverId:string):Promise<SafeRadarResult>{
  const {data:{session},error}=await supabase.auth.getSession();
  const publicKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if(error||!session?.access_token||!publicKey)throw new Error("Sessão expirada. Entre novamente.");
  const response=await fetch(
    "https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/radar/dns?server_id="+encodeURIComponent(serverId),{
      headers:{"Authorization":"Bearer "+session.access_token,"x-sm-public-key":publicKey,"Accept":"application/json"},
      cache:"no-store",signal:AbortSignal.timeout(12000)
    }
  );
  if(response.status===404)throw new Error("RADAR_VALIDATING");
  if(response.status===403)throw new Error("Este servidor não pertence à sua conta.");
  if(response.status===401)throw new Error("Sessão expirada. Entre novamente.");
  if(!response.ok)throw new Error("Não foi possível consultar o Radar agora.");
  const raw:unknown=await response.json();
  if(!raw||typeof raw!=="object"||!("verifiedOwnership" in raw)||raw.verifiedOwnership!==true||
     !("record" in raw)||!raw.record||typeof raw.record!=="object"||
     !("serverId" in raw.record)||!("diagnosis" in raw.record)||!("explanation" in raw.record))
    throw new Error("O resultado ainda não está disponível.");
  const payload=raw as SafeRadarResult;
  if(payload.record.serverId!==serverId || !Object.prototype.hasOwnProperty.call(tone,payload.record.diagnosis))
    throw new Error("O resultado ainda não está disponível.");
  return payload;
}
type SupplementalComparison = {
  diagnosis:"responding"|"different"|"not_found"|"inconclusive";
  label:string;
  explanation:string;
  lastCheckedAt:string;
  fromRecentCheck:boolean;
};
async function compareDnsWithPublicResolvers(serverId:string):Promise<SupplementalComparison>{
  const {data:{session},error}=await supabase.auth.getSession();
  const publicKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if(error||!session?.access_token||!publicKey)throw new Error("Entre novamente para verificar o DNS.");
  const response=await fetch(
    "https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/radar/doh/compare?server_id="+encodeURIComponent(serverId),{
      method:"POST",
      headers:{"Authorization":"Bearer "+session.access_token,"x-sm-public-key":publicKey,"Accept":"application/json"},
      cache:"no-store",
      signal:AbortSignal.timeout(16000)
    }
  );
  if(response.status===403)throw new Error("Você não tem permissão para verificar este servidor.");
  if(response.status===409)throw new Error("Este servidor ainda está aguardando sincronização com as verificações.");
  if(response.status===422)throw new Error("Ative o monitoramento DNS do servidor e confira seu endereço.");
  if(response.status===429)throw new Error("Limite de consultas atingido. Tente novamente mais tarde.");
  if(response.status===401)throw new Error("Sessão expirada. Entre novamente.");
  if(!response.ok)throw new Error("Não foi possível concluir a comparação DNS. Tente novamente depois.");
  const json:unknown=await response.json();
  if(!json||typeof json!=="object"||!("result" in json)||!json.result||typeof json.result!=="object"||
    !("diagnosis" in json.result)||!("lastCheckedAt" in json.result))throw new Error("Resultado temporariamente indisponível.");
  const result=json.result as SupplementalComparison;
  if(!["responding","different","not_found","inconclusive"].includes(result.diagnosis)||typeof result.explanation!=="string"||
    typeof result.label!=="string"||typeof result.lastCheckedAt!=="string")throw new Error("Resultado não reconhecido.");
  return result;
}

/**
 * Integrated into the existing DNS monitoring tab; no new menu or service.
 * All vendor/source data remains private in D1; this component renders only
 * the public allowlisted diagnosis after two independent ownership checks.
 */
export function RadarInteligenteDns({serverId}:{serverId:string}){
  const [opened,setOpened]=useState(false);
  const [consent,setConsent]=useState(false);
  const [comparing,setComparing]=useState(false);
  const [comparison,setComparison]=useState<SupplementalComparison|null>(null);
  const [compareError,setCompareError]=useState<string|null>(null);
  const handleComparison=async()=>{
    if(comparing||!consent)return;
    setComparing(true);setCompareError(null);
    try{setComparison(await compareDnsWithPublicResolvers(serverId));}
    catch(e){setComparison(null);setCompareError(e instanceof Error?e.message:"Falha temporária ao comparar DNS.");}
    finally{setComparing(false);}
  };
  const q=useQuery({
    queryKey:["radar-inteligente-dns",serverId],
    queryFn:()=>getOwnedRadar(serverId),
    enabled:opened,
    staleTime:60_000,
    retry:false,
    refetchOnWindowFocus:false,
  });
  const diagnosis=q.data?.record;
  const validating=q.isError && q.error instanceof Error && q.error.message==="RADAR_VALIDATING";
  return <section aria-label="Radar Inteligente DNS" className="rounded-2xl border border-sky-500/25 bg-gradient-to-br from-[#0d2543] via-card to-card p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-sky-300"><ShieldCheck className="h-4 w-4"/>Stream Monitor</span>
        <h3 className="mt-2 text-lg font-extrabold">Radar Inteligente DNS</h3>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          Analisa sinais de restrição de acesso de forma separada das falhas comuns do servidor.
          Nenhum resultado inconclusivo será tratado como bloqueio confirmado.
        </p>
      </div>
      <Button variant="outline" size="sm" className="h-10 rounded-xl border-sky-400/30"
        disabled={q.isFetching} onClick={()=>opened?void q.refetch():setOpened(true)}>
        <RefreshCw className={`mr-2 h-4 w-4 ${q.isFetching?"animate-spin":""}`}/>
        {opened?"Consultar novamente":"Consultar diagnóstico"}
      </Button>
    </div>
    <div className="mt-4 space-y-3 rounded-xl border border-sky-500/20 bg-slate-950/25 p-3 sm:p-4">
      <div>
        <h4 className="text-sm font-bold text-foreground">Comparação complementar de DNS</h4>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Compare a resolução do domínio em duas consultas públicas externas, sem precisar de chave de API.
          Respostas diferentes não significam bloqueio regional ou oficial.
        </p>
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
        <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500"/>
        <span>Autorizo consultar somente o domínio público deste servidor em serviços DNS externos. Nenhum usuário, senha ou endereço de conteúdo será enviado.</span>
      </label>
      <Button type="button" size="sm" variant="outline" className="rounded-xl border-sky-400/30"
        disabled={!consent||comparing} onClick={()=>void handleComparison()}>
        <RefreshCw className={`mr-2 h-4 w-4 ${comparing?"animate-spin":""}`}/>
        {comparing?"Comparando...":"Comparar DNS agora"}
      </Button>
      {compareError&&<p role="alert" className="text-xs text-amber-300">{compareError}</p>}
      {comparison&&<div role="status" className="space-y-2 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3">
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
          comparison.diagnosis==="responding"?tone.normal:
          comparison.diagnosis==="different"?tone.unstable:comparison.diagnosis==="not_found"?tone.unstable:tone.analysis
        }`}>{comparison.label}</span>
        <p className="text-sm leading-relaxed">{comparison.explanation}</p>
        <p className="text-xs text-muted-foreground">Última consulta: {when(comparison.lastCheckedAt)}
          {comparison.fromRecentCheck?" · Resultado recente reutilizado":""}
        </p>
      </div>}
    </div>
    {opened&&<div className="mt-4 border-t border-sky-500/15 pt-4">
      {q.isFetching&&!diagnosis&&<p role="status" className="text-sm text-muted-foreground">Consultando evidências recentes…</p>}
      {validating&&<p role="status" className="rounded-xl border border-slate-500/25 bg-slate-500/5 p-3 text-sm text-muted-foreground">
        O diagnóstico está em validação de segurança e ainda não foi liberado para esta conta. O monitoramento DNS normal continua funcionando.
      </p>}
      {q.isError&&!validating&&<p role="alert" className="text-sm text-amber-300">
        {q.error instanceof Error?q.error.message:"Não foi possível consultar o Radar."}
      </p>}
      {diagnosis&&<div className="space-y-3">
        <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${tone[diagnosis.diagnosis]}`}>{diagnosis.label}</span>
        <p className="text-sm leading-relaxed text-foreground">{diagnosis.explanation}</p>
        {diagnosis.diagnosis==="blocked"&&<p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldAlert className="h-4 w-4 text-rose-400"/>
          {diagnosis.evidenceType==="documented"?"Restrição documentada e verificada":"Evidências técnicas verificadas de restrição"}
        </p>}
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="h-4 w-4"/>
          Última verificação: {when(diagnosis.lastCheckedAt)}
        </p>
        {!!q.data?.history?.length&&<details className="rounded-xl border border-border/55 bg-background/30 p-3 text-xs">
          <summary className="cursor-pointer font-semibold">Histórico de diagnósticos</summary>
          <div className="mt-3 space-y-2">{q.data.history.map((item,i)=><p key={i} className="text-muted-foreground">{when(item.at)} · {item.label}</p>)}</div>
        </details>}
      </div>}
    </div>}
  </section>;
}
