/**
 * Stream Monitor Radar DNS — public-facing contract.
 *
 * No provider/source identity, URL, raw record, endpoint, API metadata, token,
 * network fingerprint or internal classifier reason leaves this allowlist.
 * Always authorize ownership and check feature flags BEFORE calling this.
 */
const iso = (ms) => Number.isFinite(Number(ms)) && Number(ms) > 0 && Number(ms) <= Date.now()+86_400_000
  ? new Date(Number(ms)).toISOString() : null;
const safeId = (v) => typeof v==="string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;

export function toResellerDiagnosis(state) {
  if (!state || typeof state!=="object") return {
    status:"analysis", label:"Em análise",
    message:"Ainda não há verificações suficientes para concluir a situação do DNS."
  };
  const technical = (()=>{try{
    return typeof state.technical_json==="string" ? JSON.parse(state.technical_json) : {};
  }catch{return {}}})();
  const isBrazilian = technical?.brNetworkEvidenceVerified===true &&
    Number(technical?.brNetworkCount)>=2 &&
    technical?.brReachableComparison===true;
  // No prediction of future blocking is ever displayed as a confirmed outcome.
  if(state.status==="risk" || state.status==="unknown") return {
    status:"analysis",label:"Em análise",
    message:"Os resultados ainda são insuficientes ou contraditórios. Nenhuma evidência suficiente de bloqueio foi identificada nas verificações disponíveis."
  };
  if(state.status==="confirmed" && state.confidence==="high" &&
    ["independent_network_evidence","verified_documented_block"].includes(state.reason_code)){
    const documentary=state.reason_code==="verified_documented_block";
    return {
      status:"blocked",label:"Bloqueio identificado",
      evidenceType:documentary?"documented":"network_observation",
      message:documentary
        ?"O Stream Monitor identificou uma restrição oficialmente documentada. Consulte os detalhes para verificar a situação atual."
        :"O Stream Monitor identificou evidências técnicas verificadas de restrição de acesso ao DNS monitorado. Consulte os detalhes para verificar a situação atual."
    };
  }
  if(state.status==="normalized") return {
    status:"normal",label:"DNS funcionando normalmente",
    message:"As verificações mais recentes indicam que o acesso ao DNS voltou a funcionar nas redes testadas."
  };
  if(state.status==="normal") return {
    status:"normal",label:"DNS funcionando normalmente",
    message:"O DNS respondeu às verificações recentes nas redes testadas. Isso não confirma a disponibilidade dos conteúdos ou de todas as redes."
  };
  if(state.status==="possible" && isBrazilian) return {
    status:"regional",label:"Possível bloqueio regional",
    message:"O Stream Monitor identificou possíveis restrições de acesso ao seu DNS em determinadas redes brasileiras. Estamos realizando verificações adicionais."
  };
  if(state.status==="possible" || (Number(state.dns_partial)>0 && state.status!=="confirmed")) return {
    status:"unstable",label:"Instabilidade detectada",
    message:"O Stream Monitor identificou respostas diferentes entre verificações. Isso pode ser instabilidade do servidor ou da rede; ainda não há bloqueio confirmado."
  };
  return {status:"analysis",label:"Em análise",
    message:"Ainda não há evidência suficiente para confirmar bloqueio ou funcionamento normal."};
}

/** Construct brand-only JSON from scratch: never spread D1 rows. */
export function toResellerRecord(row) {
  const id=safeId(row?.server_id);
  if(!id)throw new Error("invalid_radar_server_id");
  const diagnosis=toResellerDiagnosis(row);
  return Object.freeze({
    serverId:id,
    diagnosis:diagnosis.status,
    label:diagnosis.label,
    explanation:diagnosis.message,
    ...(diagnosis.evidenceType?{evidenceType:diagnosis.evidenceType}:{}),
    lastCheckedAt:iso(row.last_checked_ms),
  });
}

/** Transitions: no source names, raw reason codes or provenance allowed. */
export function toResellerHistory(rows) {
  return (Array.isArray(rows)?rows:[]).slice(0,15).map(row=>{
    const result=toResellerDiagnosis(row);
    return {label:result.label,at:iso(row.occurred_ms)};
  });
}

/** Template only. Dispatch is independently disabled in the Radar outbox. */
export function formatRadarTelegram({label,serverName,lastCheckedAt}={}) {
  const safeName=String(serverName||"DNS monitorado").replace(/[\r\n<>]/g," ").slice(0,100);
  const message=label==="Possível bloqueio regional"
    ?"Identificamos possíveis restrições de acesso ao seu DNS em determinadas redes brasileiras. A situação ainda está em análise."
    :label==="Bloqueio identificado"
      ?"Identificamos evidências verificadas de restrição de acesso ao DNS monitorado. Consulte o painel para entender a situação."
      :label==="DNS funcionando normalmente"
        ?"As verificações recentes indicam que o acesso ao DNS voltou a funcionar nas redes testadas."
        :"Identificamos uma alteração nas verificações do DNS. Consulte o painel para entender a situação.";
  return ["STREAM MONITOR — AVISO DE DNS",safeName,message,
    lastCheckedAt?("Última verificação: "+String(lastCheckedAt).slice(0,25)):"",
    "Acesse o painel Stream Monitor para mais informações."].filter(Boolean).join("\n\n");
}
