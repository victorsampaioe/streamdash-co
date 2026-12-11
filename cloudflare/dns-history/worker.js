const DB_ORIGIN="https://yiwyfiaqehhmngqngxvx.supabase.co";
const ORIGINS=new Set(["https://streammonitor.site","https://www.streammonitor.site","https://streammonitor-cloudflare-preview.pages.dev","https://staging.streammonitor.site","https://streamdash-co.lovable.app","https://id-preview--53f0eb67-2e35-46bc-9ab5-dc7ffc20dcbd.lovable.app"]);
function headers(origin){return {"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","vary":"Origin",...(ORIGINS.has(origin)?{"access-control-allow-origin":origin,"access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"Authorization, x-sm-public-key, Content-Type","access-control-max-age":"600"}:{})};}
function output(data,status,origin){return new Response(JSON.stringify(data),{status,headers:headers(origin)});}
async function remote(url,auth,key){
 const r=await fetch(url,{headers:{authorization:auth,apikey:key,accept:"application/json"},signal:AbortSignal.timeout(7500),cf:{cacheTtl:0,cacheEverything:false}});
 if(!r.ok)throw new Error("auth_http_"+r.status);
 return r.json();
}
// Appended to streammonitor-dns-history Worker. The origin identity endpoint
// verifies the JWT before a second, server-side admin role check.
// All returned data is derived from Cloudflare D1; source provenance is private.
// Only safe HTTPS origins reach the browser, even for administrators.
// Full original provenance remains in private D1. No tokens in URL queries.
function safeRadarDocumentUrl(value){
 try{
  if(typeof value!=="string"||!value)return null;
  const url=new URL(value);
  if(url.protocol!=="https:"||url.username||url.password)return null;
  url.search="";url.hash="";
  return url.href;
 }catch{return null;}
}
async function radarAdminData(request,env,origin){
 const authorization=request.headers.get("authorization")||"";
 const key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(authorization)||
    !/^[A-Za-z0-9._-]{15,4096}$/.test(key))
   return output({error:"login_required"},401,origin);
 try{
  const user=await remote(DB_ORIGIN+"/auth/v1/user",authorization,key);
  if(!/^[0-9a-f-]{36}$/i.test(user?.id||""))
    return output({error:"login_required"},401,origin);
  // A verified master account or a live admin-role decision is required.
  let permitted=String(user.email||"").trim().toLowerCase()==="victorsampaio133@gmail.com";
  if(!permitted){
   const roleResponse=await fetch(DB_ORIGIN+"/rest/v1/rpc/has_role",{
     method:"POST",
     headers:{authorization,apikey:key,accept:"application/json","content-type":"application/json"},
     body:JSON.stringify({_user_id:user.id,_role:"admin"}),
     signal:AbortSignal.timeout(7500),
     cf:{cacheTtl:0,cacheEverything:false}
   });
   if(!roleResponse.ok)return output({error:"admin_role_unavailable"},503,origin);
   permitted=(await roleResponse.json())===true;
  }
  if(!permitted)return output({error:"administrator_only"},403,origin);
  if(!env.DNS_DB)return output({error:"radar_unavailable"},503,origin);
  const [states,transitions,run,control,sources,evidence,runs,outbox,dohChecks]=await Promise.all([
   env.DNS_DB.prepare(
     "SELECT t.server_id,t.host,COALESCE(s.status,'unknown') status,"+
     "COALESCE(s.confidence,'low') confidence,s.first_identified_ms,"+
     "s.last_checked_ms,s.reason_code,s.technical_json "+
     "FROM edge_target_mirror t LEFT JOIN radar_states s ON s.server_id=t.server_id "+
     "WHERE t.active=1 ORDER BY t.host ASC LIMIT 400"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT server_id,to_status,reason_code,occurred_ms FROM radar_transitions "+
     "ORDER BY occurred_ms DESC LIMIT 600"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT finished_ms,targets_seen,states_changed,error_code "+
     "FROM radar_runs ORDER BY started_ms DESC LIMIT 1"
   ).first(),
   env.DNS_DB.prepare(
     "SELECT key,value FROM radar_control WHERE key IN "+
     "('reseller_access_enabled','telegram_dispatch_enabled','feed_ingestion_enabled','ownership_verified_until_ms')"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT id,source_label,homepage,feed_url,feed_format,usage_rights,approved,enabled,last_fetch_ms,created_ms,modified_ms FROM radar_sources ORDER BY created_ms DESC LIMIT 40"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT id,source_id,source_record_key,host,evidence_kind,network_id,evidence_verdict,verification,observed_ms,effective_ms,expires_ms,sha256,source_url,created_ms FROM radar_evidence ORDER BY observed_ms DESC LIMIT 100"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT run_id,kind,started_ms,finished_ms,targets_seen,states_changed,error_code FROM radar_runs ORDER BY started_ms DESC LIMIT 25"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT delivery_status,COUNT(*) AS items FROM radar_outbox GROUP BY delivery_status"
   ).all(),
   env.DNS_DB.prepare(
     "SELECT server_id,owner_id,host,checked_at_ms,verdict,providers_json FROM radar_doh_checks ORDER BY checked_at_ms DESC LIMIT 35"
   ).all()
  ]);
  const histories=new Map();
  for(const h of transitions.results||[]){
   if(!histories.has(h.server_id))histories.set(h.server_id,[]);
   const events=histories.get(h.server_id);
   if(events.length<8)events.push({
     at:new Date(h.occurred_ms).toISOString(),status:h.to_status,
     description:"Alteração identificada pelas verificações do Radar"
   });
  }
  const descriptions={
   reachable_on_tested_networks:"Sem bloqueio identificado nos testes disponíveis.",
   repeated_network_disagreement:"Diferenças persistentes de acesso entre verificações. Situação em investigação.",
   independent_network_evidence:"Restrição confirmada por evidências independentes verificadas.",
   verified_future_record:"Risco de restrição futura documentado, ainda não confirmado.",
   previous_restriction_cleared:"Acesso voltou a responder nas redes verificadas.",
   recovery_monitoring:"Acesso normalizado, sob acompanhamento.",
   recovery_not_yet_verified:"Recuperação ainda não comprovada por testes independentes.",
   insufficient_evidence:"Dados insuficientes para concluir se existe uma restrição."
  };
  const allowedStatuses=new Set(["unknown","normal","possible","confirmed","risk","normalized"]);
  const records=(states.results||[]).map(r=>{
   let tech={};
   try{tech=JSON.parse(r.technical_json||"{}")}catch{}
   const status=allowedStatuses.has(r.status)?r.status:"unknown";
   return {
     id:r.server_id,
     name:r.host,
     host:r.host,
     status,
     confidence:["low","medium","high"].includes(r.confidence)?r.confidence:"low",
     identifiedAt:Number.isFinite(r.first_identified_ms)?new Date(r.first_identified_ms).toISOString():null,
     lastCheckedAt:Number.isFinite(r.last_checked_ms)?new Date(r.last_checked_ms).toISOString():null,
     regions:Array.isArray(tech.regions)?tech.regions.filter(x=>typeof x==="string").slice(0,8):[],
     technicalSummary:descriptions[r.reason_code]||"Aguardando verificação técnica suficiente.",
     reasonCode:r.reason_code||"insufficient_evidence",
     technicalDetails:{
      dnsOk:Number(tech.dns_ok||0),dnsPartial:Number(tech.dns_partial||0),
      dnsDown:Number(tech.dns_down||0),httpUp:Number(tech.http_up||0),
      httpDown:Number(tech.http_down||0),
      regions:Array.isArray(tech.regions)?tech.regions.slice(0,8):[]
     },
     history:histories.get(r.server_id)||[]
   };
  });
  const flags=Object.fromEntries((control.results||[]).map(x=>[x.key,x.value]));
  return output({
   verifiedOwnership:true,
   lastUpdatedAt:Number.isFinite(run?.finished_ms)?new Date(run.finished_ms).toISOString():null,
   servers:records,
   diagnostics:{
    sources:(sources.results||[]).map(x=>({
     id:x.id,label:x.source_label,homepage:safeRadarDocumentUrl(x.homepage),feedUrl:safeRadarDocumentUrl(x.feed_url),
     feedFormat:x.feed_format,usageRights:x.usage_rights,
     approved:x.approved===1,enabled:x.enabled===1,
     lastFetchedAt:Number(x.last_fetch_ms)>0?new Date(x.last_fetch_ms).toISOString():null
    })),
    evidence:(evidence.results||[]).map(x=>({
     id:x.id,sourceId:x.source_id,host:x.host,
     evidenceKind:x.evidence_kind,network:x.network_id,
     verdict:x.evidence_verdict,verification:x.verification,
     observedAt:new Date(x.observed_ms).toISOString(),
     effectiveAt:x.effective_ms?new Date(x.effective_ms).toISOString():null,
     expiresAt:x.expires_ms?new Date(x.expires_ms).toISOString():null,
     documentUrl:safeRadarDocumentUrl(x.source_url),sha256:x.sha256
    })),
    recentRuns:(runs.results||[]).map(x=>({
     id:x.run_id,type:x.kind,startedAt:new Date(x.started_ms).toISOString(),
     finishedAt:x.finished_ms?new Date(x.finished_ms).toISOString():null,
     examined:x.targets_seen,changed:x.states_changed,errorCode:x.error_code
    })),
    deliveryQueue:(outbox.results||[]).map(x=>({status:x.delivery_status,count:x.items})),
    ownershipSnapshotVerifiedUntil:Number(flags.ownership_verified_until_ms||0),
    dohChecks:(dohChecks.results||[]).map(x=>{
     let providers=[];try{const p=JSON.parse(x.providers_json||"[]");providers=Array.isArray(p)?p.map(y=>({
      source:y.sourceId,rcode:y.code,answers:y.answers,latencyMs:y.latencyMs,error:y.error
     })):[]}catch{}
     return {serverId:x.server_id,host:x.host,checkedAt:new Date(x.checked_at_ms).toISOString(),verdict:x.verdict,providers};
    }),
    costs:{tracking:"not_configured",currency:null,amount:null},
    apiLimits:{tracking:"not_configured",remaining:null}
   },
   overview:{
     mode:"admin_preview",
     scheduled:!!run?.finished_ms,
     scanned:Number(run?.targets_seen||0),
     knownTargets:records.length,
     lastError:run?.error_code||null,
     feedEnabled:flags.feed_ingestion_enabled==="true",
     notificationsEnabled:flags.telegram_dispatch_enabled==="true",
     resellerAccessEnabled:flags.reseller_access_enabled==="true"
   }
  },200,origin);
 }catch{
  return output({error:"radar_admin_temporarily_unavailable"},503,origin);
 }
}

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

function toResellerDiagnosis(state) {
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
function toResellerRecord(row) {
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
function toResellerHistory(rows) {
  return (Array.isArray(rows)?rows:[]).slice(0,15).map(row=>{
    const result=toResellerDiagnosis(row);
    return {label:result.label,at:iso(row.occurred_ms)};
  });
}

/** Template only. Dispatch is independently disabled in the Radar outbox. */
function formatRadarTelegram({label,serverName,lastCheckedAt}={}) {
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

/**
 * Mount inside the EXISTING dns-history Worker (not a new product).
 * Requires the verified JWT helper remote(), DB_ORIGIN, output() and the
 * allowlisted toResellerRecord/toResellerHistory from reseller-contract.mjs.
 * This endpoint is intentionally OFF until tenant ownership is independently
 * validated and both kill switches are enabled after security testing.
 */
async function radarResellerData(request,env,origin){
  if(!env.DNS_DB || env.RADAR_RESELLER_API_ENABLED!=="true")
    return output({error:"not_found"},404,origin);
  const [access,ownership]=await Promise.all([
    env.DNS_DB.prepare("SELECT value FROM radar_control WHERE key='reseller_access_enabled'").first(),
    env.DNS_DB.prepare("SELECT value FROM radar_control WHERE key='ownership_verified_until_ms'").first()
  ]);
  if(access?.value!=="true" || Number(ownership?.value||0)<=Date.now())
    return output({error:"not_found"},404,origin);
  const url=new URL(request.url);
  const serverId=url.searchParams.get("server_id")||"";
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(serverId))
    return output({error:"invalid_server_id"},400,origin);
  const auth=request.headers.get("authorization")||"";
  const key=request.headers.get("x-sm-public-key")||"";
  if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(auth) ||
     !/^[A-Za-z0-9._-]{15,4096}$/.test(key))
    return output({error:"login_required"},401,origin);
  try{
    const user=await remote(DB_ORIGIN+"/auth/v1/user",auth,key);
    if(!/^[0-9a-f-]{36}$/i.test(user?.id||""))
      return output({error:"login_required"},401,origin);
    // PostgreSQL's live RLS is the first authority; D1 owner is the second.
    const entitled=await remote(DB_ORIGIN+"/rest/v1/rpc/radar_current_user_entitled",auth,key);
    if(entitled!==true)return output({error:"active_plan_required"},403,origin);
    const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id,owner_id&id=eq."+serverId+"&owner_id=eq."+user.id,auth,key);
    if(!Array.isArray(owned) || owned.length!==1 || owned[0].id!==serverId || owned[0].owner_id!==user.id)
      return output({error:"not_authorized_for_server"},403,origin);
    const row=await env.DNS_DB.prepare(
      "SELECT server_id,owner_id,status,confidence,reason_code,technical_json,dns_partial,last_checked_ms "+
      "FROM radar_states WHERE server_id=? AND owner_id=? LIMIT 1"
    ).bind(serverId,user.id).first();
    if(!row)return output({
      verifiedOwnership:true,
      record:{serverId,diagnosis:"analysis",label:"Em análise",
        explanation:"Não há resultados suficientes para concluir a situação do DNS.",
        lastCheckedAt:null},
      history:[]
    },200,origin);
    const transitions=await env.DNS_DB.prepare(
      "SELECT to_status AS status,occurred_ms FROM radar_transitions "+
      "WHERE owner_id=? AND server_id=? ORDER BY occurred_ms DESC LIMIT 12"
    ).bind(user.id,serverId).all();
    // Never spread D1 rows into JSON: only the allowlisted contract crosses.
    return output({verifiedOwnership:true,
      record:toResellerRecord(row),
      history:toResellerHistory(transitions.results||[])
    },200,origin);
  }catch{
    return output({error:"radar_temporarily_unavailable"},503,origin);
  }
}


/**
 * Tenant-only Radar list. Inline into streammonitor-dns-history Worker,
 * after existing toResellerDiagnosis/toResellerRecord helpers.
 * The live auth.uid() entitlement RPC never accepts an arbitrary user id.
 * No source/vendor identities, evidence URLs, raw DNS data or owner secrets leak.
 */
async function radarResellerMine(request,env,origin){
  if(!env.DNS_DB || env.RADAR_RESELLER_API_ENABLED!=="true")
    return output({error:"not_found"},404,origin);
  const access=await env.DNS_DB.prepare(
    "SELECT value FROM radar_control WHERE key='reseller_access_enabled'"
  ).first();
  if(access?.value!=="true")return output({error:"not_found"},404,origin);
  const auth=request.headers.get("authorization")||"";
  const key=request.headers.get("x-sm-public-key")||"";
  if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(auth) ||
    !/^[A-Za-z0-9._-]{15,4096}$/.test(key))
    return output({error:"login_required"},401,origin);
  try{
    const user=await remote(DB_ORIGIN+"/auth/v1/user",auth,key);
    if(!/^[a-f0-9]{8}-[a-f0-9-]{27,36}$/i.test(user?.id||""))
      return output({error:"login_required"},401,origin);
    const entitled=await remote(DB_ORIGIN+"/rest/v1/rpc/radar_current_user_entitled",auth,key);
    if(entitled!==true)return output({error:"active_plan_required"},403,origin);
    const live=await remote(DB_ORIGIN+"/rest/v1/servers?select=id,name,host,owner_id,monitoring_paused&owner_id=eq."+
      encodeURIComponent(user.id)+"&order=name.asc&limit=401",auth,key);
    if(!Array.isArray(live)||live.length>400)return output({error:"account_server_limit"},503,origin);
    if(live.some(x=>x?.owner_id!==user.id||typeof x.id!=="string"))
      return output({error:"ownership_verification_failed"},503,origin);
    if(!live.length)return output({verifiedOwnership:true,lastUpdatedAt:null,servers:[]},200,origin);
    const ids=live.map(x=>x.id);
    const [rows,transitions,lastRun]=await Promise.all([
      env.DNS_DB.prepare(
        "SELECT server_id,owner_id,host,status,confidence,reason_code,technical_json,dns_partial,"+
        "last_checked_ms,first_identified_ms FROM radar_states "+
        "WHERE owner_id=? AND server_id IN (SELECT value FROM json_each(?)) LIMIT 400"
      ).bind(user.id,JSON.stringify(ids)).all(),
      env.DNS_DB.prepare(
        "SELECT server_id,to_status,occurred_ms FROM radar_transitions "+
        "WHERE owner_id=? AND server_id IN (SELECT value FROM json_each(?)) "+
        "ORDER BY occurred_ms DESC LIMIT 500"
      ).bind(user.id,JSON.stringify(ids)).all(),
      env.DNS_DB.prepare("SELECT finished_ms FROM radar_runs ORDER BY started_ms DESC LIMIT 1").first()
    ]);
    const byId=new Map((rows.results||[]).map(x=>[x.server_id,x]));
    const histories=new Map();
    for(const h of transitions.results||[]){
      const list=histories.get(h.server_id)||[];
      if(list.length>=8)continue;
      const safe=toResellerDiagnosis({status:h.to_status});
      const parsed=iso(h.occurred_ms);
      if(parsed)list.push({at:parsed,status:safe.status==="normal"?"normal":"unknown",
        description:safe.message.slice(0,180)});
      histories.set(h.server_id,list);
    }
    const normHost=x=>String(x||"").trim().toLowerCase().replace(/\.$/,"").replace(/:\d{1,5}$/,"");
    const servers=live.map(s=>{
      const state=byId.get(s.id);
      const good=state&&state.owner_id===user.id&&
        normHost(state.host)===normHost(s.host)&&s.monitoring_paused!==true;
      const safe=good?toResellerDiagnosis(state):toResellerDiagnosis(null);
      const kind=safe.status==="normal"?"normal":
        safe.status==="blocked"?"confirmed":
        safe.status==="regional"?"possible":"unknown";
      return {
        id:s.id,name:String(s.name||"DNS monitorado").slice(0,100),
        host:String(s.host||"").slice(0,255),
        status:kind,confidence:kind==="confirmed"?"high":kind==="normal"?"medium":"low",
        identifiedAt:good?iso(state.first_identified_ms):null,
        lastCheckedAt:good?iso(state.last_checked_ms):null,
        regions:[],technicalSummary:s.monitoring_paused===true?
          "O monitoramento desta DNS está pausado." :safe.message,
        history:good?(histories.get(s.id)||[]):[]
      };
    });
    return output({verifiedOwnership:true,lastUpdatedAt:iso(lastRun?.finished_ms),servers},200,origin);
  }catch{
    return output({error:"radar_temporarily_unavailable"},503,origin);
  }
}

/**
 * Radar Inteligente DNS — two public DNS-over-HTTPS resolvers.
 * Add to the existing streammonitor-dns-history Worker.
 *
 * This is ONLY a user-initiated supplemental DNS A-record comparison.
 * It cannot prove government action, Brazilian ISP blocking, or IPTV health.
 * Never return provider names, endpoints, source URLs or answers to resellers.
 *
 * The server identity and hostname are resolved by the backend; the browser
 * supplies only a server UUID after the owner explicitly agrees to compare.
 */
const DOH_UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const DOH_COOLDOWN_MS=10*60*1000;
const DOH_USER_DAILY_LIMIT=20;
const DOH_GLOBAL_DAILY_LIMIT=250;
const DOH_PROVIDERS=[
 {id:"resolver-google-doh",name:"Google Public DNS",endpoint:"https://dns.google/resolve",accept:"application/json"},
 {id:"resolver-cloudflare-doh",name:"Cloudflare 1.1.1.1",endpoint:"https://cloudflare-dns.com/dns-query",accept:"application/dns-json"},
];
function dohHost(raw){
 if(typeof raw!=="string"||raw.length>2048)return null;
 let value=raw.trim();
 try{
  if(/^https?:\/\//i.test(value)){
   const uri=new URL(value);
   if(uri.username||uri.password||!["http:","https:"].includes(uri.protocol))return null;
   value=uri.hostname;
  }else if(/[\/:?#@\\]/.test(value))return null;
 }catch{return null;}
 value=value.toLowerCase().replace(/\.$/,"");
 if(value.length<4||value.length>253||/[^a-z0-9.-]/.test(value)||value.includes(".."))return null;
 const labels=value.split(".");
 if(labels.length<2||labels.some(l=>!l||l.length>63||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)$/.test(l)))return null;
 const suffix=labels[labels.length-1];
 if(!/^[a-z]{2,24}$/.test(suffix)||["local","localhost","lan","internal","test","invalid","onion","example","home","corp"].includes(suffix))return null;
 if(/^\d+\.\d+\.\d+\.\d+$/.test(value))return null;
 return value;
}
function safeDoHStatus(kind,checkedMs,cached=false){
 const messages={
  responding:["DNS respondendo","O endereço respondeu às duas consultas complementares de DNS. Isso não confirma canais, filmes ou acesso em todas as redes."],
  different:["Respostas diferentes","As consultas complementares apresentaram respostas diferentes. Pode ser cache, configuração, instabilidade ou diferença de resolução. Não há bloqueio confirmado."],
  not_found:["DNS não localizado","O nome não foi encontrado nas duas consultas complementares. Revise a configuração e compare com o histórico do seu servidor. Isso não confirma bloqueio."],
  inconclusive:["Em análise","Não foi possível obter respostas suficientes nas consultas complementares. Tente novamente mais tarde; não é possível concluir que houve bloqueio."]
 };
 const [label,explanation]=messages[kind]||messages.inconclusive;
 return {diagnosis:kind,label,explanation,lastCheckedAt:new Date(checkedMs).toISOString(),fromRecentCheck:cached};
}
async function dohLookup(provider,host){
 const started=Date.now();
 const url=new URL(provider.endpoint);
 url.searchParams.set("name",host);
 url.searchParams.set("type","A");
 if(provider.id==="resolver-google-doh")url.searchParams.set("edns_client_subnet","0.0.0.0/0");
 try{
  const r=await fetch(url.toString(),{
   method:"GET",headers:{Accept:provider.accept},
   redirect:"manual",cache:"no-store",
   signal:AbortSignal.timeout(4500),
  });
  if(!r.ok)return {sourceId:provider.id,code:null,answers:0,latencyMs:Date.now()-started,error:"http_"+r.status};
  const size=Number(r.headers.get("content-length")||0);
  if(size>16384)return {sourceId:provider.id,code:null,answers:0,latencyMs:Date.now()-started,error:"oversized_response"};
  const raw=await r.text();
  if(raw.length>16384)throw Error("oversized_response");
  const data=JSON.parse(raw);
  if(!Number.isInteger(data?.Status)||data.Status<0||data.Status>15)throw Error("invalid_dns_response");
  const answers=(Array.isArray(data.Answer)?data.Answer:[]).filter(a=>
   a&&a.type===1&&typeof a.data==="string"&&
   /^\d{1,3}(?:\.\d{1,3}){3}$/.test(a.data)&&
   a.data.split(".").every(x=>Number(x)<=255));
  return {sourceId:provider.id,code:data.Status,answers:answers.length,latencyMs:Date.now()-started,error:null};
 }catch(error){
  return {sourceId:provider.id,code:null,answers:0,latencyMs:Date.now()-started,
   error:typeof error?.message==="string"&&error.message==="oversized_response"?"oversized_response":"request_unavailable"};
 }
}
function dohVerdict(results){
 const [a,b]=results;
 if(a?.code===0&&b?.code===0&&a.answers>0&&b.answers>0)return "responding";
 if(a?.code===3&&b?.code===3)return "not_found";
 if(a?.code===null||b?.code===null)return "inconclusive";
 if((a.code===0&&a.answers>0)!==(b.code===0&&b.answers>0)||a.code!==b.code)return "different";
 return "inconclusive";
}
async function reserveDoHBudget(db,bucket,maximum,now){
 await db.prepare("INSERT OR IGNORE INTO radar_doh_budget(bucket,uses,updated_ms) VALUES(?,0,?)").bind(bucket,now).run();
 const check=await db.prepare(
  "UPDATE radar_doh_budget SET uses=uses+1,updated_ms=? WHERE bucket=? AND uses<? RETURNING uses"
 ).bind(now,bucket,maximum).first();
 return !!check;
}
async function radarDohCompare(request,env,origin){
 if(!env.DNS_DB)return output({error:"temporarily_unavailable"},503,origin);
 const url=new URL(request.url),serverId=url.searchParams.get("server_id")||"";
 if(!DOH_UUID.test(serverId))return output({error:"invalid_server_id"},400,origin);
 const jwt=request.headers.get("authorization")||"";
 const key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(jwt)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))
  return output({error:"login_required"},401,origin);
 try{
  const user=await remote(DB_ORIGIN+"/auth/v1/user",jwt,key);
  if(!DOH_UUID.test(user?.id||""))return output({error:"login_required"},401,origin);
  // Revalidate live membership and hostname against RLS on every check.
  // owner_id must match the signed-in user even if an admin can read more.
  const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id,owner_id,host,dns_enabled,monitoring_paused&id=eq."+serverId,jwt,key);
  if(!Array.isArray(owned)||owned.length!==1||owned[0].id!==serverId||owned[0].owner_id!==user.id)
   return output({error:"server_not_authorized"},403,origin);
  const live=owned[0],host=dohHost(live.host);
  if(!host||live.dns_enabled!==true||live.monitoring_paused===true)
   return output({error:"server_ineligible"},422,origin);
  // Secondary integrity check: the signed mirror must have the exact host.
  const mirror=await env.DNS_DB.prepare("SELECT host,active FROM edge_target_mirror WHERE server_id=? LIMIT 1").bind(serverId).first();
  if(!mirror||mirror.active!==1||dohHost(mirror.host)!==host)
   return output({error:"server_sync_pending"},409,origin);

  const now=Date.now();
  const previous=await env.DNS_DB.prepare(
   "SELECT checked_at_ms,verdict FROM radar_doh_checks WHERE server_id=? AND owner_id=? AND host=?"
  ).bind(serverId,user.id,host).first();
  if(previous&&now-previous.checked_at_ms<DOH_COOLDOWN_MS)
   return output({result:safeDoHStatus(previous.verdict,previous.checked_at_ms,true)},200,origin);

  const lock=await env.DNS_DB.prepare(
   "INSERT INTO radar_doh_throttle(server_id,owner_id,next_allowed_ms) VALUES(?,?,?) "+
   "ON CONFLICT(server_id) DO UPDATE SET owner_id=excluded.owner_id,next_allowed_ms=excluded.next_allowed_ms "+
   "WHERE radar_doh_throttle.next_allowed_ms<=? RETURNING next_allowed_ms"
  ).bind(serverId,user.id,now+DOH_COOLDOWN_MS,now).first();
  if(!lock)return output({error:"recent_check_in_progress"},429,origin);

  // Reset daily quotas at 00:00 Fortaleza (UTC-3, no daylight saving time).
  const day=new Date(now-3*3600000).toISOString().slice(0,10);
  const ownerBucket="owner:"+user.id+":"+day,globalBucket="global:"+day;
  if(!await reserveDoHBudget(env.DNS_DB,ownerBucket,DOH_USER_DAILY_LIMIT,now))
   return output({error:"daily_limit_reached"},429,origin);
  if(!await reserveDoHBudget(env.DNS_DB,globalBucket,DOH_GLOBAL_DAILY_LIMIT,now))
   return output({error:"global_limit_reached"},429,origin);

  // Explicit user interaction is the consent to submit this ONE public DNS
  // hostname to both external recursive resolvers. No passwords, tokens,
  // customer identity, request headers or private URLs are forwarded.
  const results=await Promise.all(DOH_PROVIDERS.map(p=>dohLookup(p,host)));
  const verdict=dohVerdict(results),checkedAt=Date.now();
  await env.DNS_DB.prepare(
   "INSERT INTO radar_doh_checks(server_id,owner_id,host,checked_at_ms,verdict,providers_json) "+
   "VALUES(?,?,?,?,?,?) ON CONFLICT(server_id) DO UPDATE SET owner_id=excluded.owner_id,host=excluded.host,"+
   "checked_at_ms=excluded.checked_at_ms,verdict=excluded.verdict,providers_json=excluded.providers_json"
  ).bind(serverId,user.id,host,checkedAt,verdict,JSON.stringify(results)).run();

  // The admin source registry reflects REAL successful requests, not plans.
  for(const item of results){
   if(item.code!==null){
    await env.DNS_DB.prepare(
     "UPDATE radar_sources SET last_fetch_ms=?,modified_ms=? "+
     "WHERE id=? AND enabled=1 AND approved=1 AND feed_format='public_dns_over_https_on_demand'"
    ).bind(checkedAt,checkedAt,item.sourceId).run();
   }
  }
  // Deliberately do not update radar_states, radar_evidence, radar_outbox
  // or classify any result as regional/government blocking.
  return output({result:safeDoHStatus(verdict,checkedAt,false)},200,origin);
 }catch{
  return output({error:"comparison_unavailable"},503,origin);
 }
}


async function monitorDiagnosis(request,env,origin){
 const id=new URL(request.url).searchParams.get("serverId")||"";
 if(!DOH_UUID.test(id))return output({error:"invalid_server_id"},400,origin);
 const jwt=request.headers.get("authorization")||"",key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(jwt)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))return output({error:"login_required"},401,origin);
 try{
  const user=await remote(DB_ORIGIN+"/auth/v1/user",jwt,key);
  if(!DOH_UUID.test(user?.id||""))return output({error:"login_required"},401,origin);
  const entitled=await remote(DB_ORIGIN+"/rest/v1/rpc/radar_current_user_entitled",jwt,key);
  if(entitled!==true)return output({error:"subscription_required"},403,origin);
  const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id,owner_id,host,dns_enabled,monitoring_paused,host_changed_at&id=eq."+id+"&owner_id=eq."+user.id,jwt,key);
  if(!Array.isArray(owned)||owned.length!==1||owned[0].owner_id!==user.id)return output({error:"server_not_authorized"},403,origin);
  const host=dohHost(owned[0].host);
  if(!host||owned[0].dns_enabled!==true||owned[0].monitoring_paused===true)return output({state:"paused",diagnosis:null},200,origin);
  const target=await env.DNS_DB.prepare("SELECT host,active,updated_at_ms FROM dns_targets WHERE server_id=?").bind(id).first();
  if(!target||target.active!==1||dohHost(target.host)!==host||Date.now()-Number(target.updated_at_ms)>180000)return output({state:"pending",diagnosis:null},200,origin);

  const row=await env.DNS_DB.prepare("SELECT * FROM monitor_evidence_v2 WHERE server_id=?").bind(id).first();
  if(!row||dohHost(row.host)!==host)return output({state:"pending",diagnosis:null},200,origin);
  const changed=Date.parse(owned[0].host_changed_at||"");
  const fresh=(ts,age)=>Number.isFinite(Number(ts))&&Number(ts)>0&&Number(ts)<=Date.now()+5000&&Date.now()-Number(ts)<=age&&(!Number.isFinite(changed)||Number(ts)>=changed);
  const dns=fresh(row.dns_at,180000)?row.dns_evidence:"stale";
  const http=fresh(row.http_at,180000)?row.http_evidence:"stale";
  const ping=fresh(row.ping_at,1200000)?row.ping_evidence:"no_recent_sample";
  const diagnostic=dns==="negative_confirmed"&&http==="responding"?"conflicting_evidence":dns==="negative_confirmed"?"dns_failure_evidence":http==="http_failure"&&dns==="resolved"?"http_failure_dns_resolves":http==="responding"&&dns==="resolved"?"dns_http_responding_not_playback":dns==="stale"||http==="stale"?"insufficient_recent_evidence":"needs_confirmation";
  return output({state:"available",diagnosis:{dns,http,ping,diagnostic,dnsAt:fresh(row.dns_at,180000)?new Date(row.dns_at).toISOString():null,httpAt:fresh(row.http_at,180000)?new Date(row.http_at).toISOString():null,pingAt:fresh(row.ping_at,1200000)?new Date(row.ping_at).toISOString():null,healthyMinutes:dns==="recovering"?Math.min(6,Number(row.healthy_minutes)||0):0,httpCode:http!=="stale"?row.http_status:null}},200,origin);
 }catch{return output({error:"diagnosis_unavailable"},503,origin);}
}

async function pingHistory(request,env,origin){
 const id=new URL(request.url).searchParams.get("serverId")||"";
 if(!DOH_UUID.test(id))return output({error:"invalid_server_id"},400,origin);
 const jwt=request.headers.get("authorization")||"",key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(jwt)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))return output({error:"login_required"},401,origin);
 try{
  const user=await remote(DB_ORIGIN+"/auth/v1/user",jwt,key);
  if(!DOH_UUID.test(user?.id||""))return output({error:"login_required"},401,origin);
  const entitled=await remote(DB_ORIGIN+"/rest/v1/rpc/radar_current_user_entitled",jwt,key);
  if(entitled!==true)return output({error:"subscription_required"},403,origin);
  const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id,owner_id,host,dns_enabled,monitoring_paused&id=eq."+id+"&owner_id=eq."+user.id,jwt,key);
  if(!Array.isArray(owned)||owned.length!==1||owned[0].owner_id!==user.id)return output({error:"server_not_authorized"},403,origin);
  const host=dohHost(owned[0].host);
  if(!host||owned[0].dns_enabled!==true||owned[0].monitoring_paused===true)return output({state:"paused",items:[]},200,origin);
  const target=await env.DNS_DB.prepare("SELECT host,active,updated_at_ms FROM dns_targets WHERE server_id=?").bind(id).first();
  if(!target||target.active!==1||dohHost(target.host)!==host||Date.now()-Number(target.updated_at_ms)>180000)return output({state:"pending",items:[]},200,origin);
  const samples=await env.DNS_DB.prepare("SELECT checked_at_ms,status,avg_rtt_ms,min_rtt_ms,max_rtt_ms,packet_loss_pct,packets_sent,packets_received FROM icmp_ping_samples WHERE host=? AND checked_at_ms>=? ORDER BY checked_at_ms DESC LIMIT 24").bind(host,Date.now()-7*86400000).all();
  const items=(samples.results||[]).map(r=>({checkedAt:new Date(r.checked_at_ms).toISOString(),status:["reachable","packet_loss","no_reply"].includes(r.status)?r.status:"unknown",avgMs:r.avg_rtt_ms,minMs:r.min_rtt_ms,maxMs:r.max_rtt_ms,lossPct:r.packet_loss_pct,sent:r.packets_sent,received:r.packets_received}));
  const fresh=items.length&&Date.now()-Date.parse(items[0].checkedAt)<=120*60000;
  return output({state:fresh?"available":items.length?"stale":"pending",items},200,origin);
 }catch{return output({error:"ping_unavailable"},503,origin);}
}

async function dualCheckHistory(request,env,origin){
 const id=new URL(request.url).searchParams.get("serverId")||"";
 if(!DOH_UUID.test(id))return output({error:"invalid_server_id"},400,origin);
 const jwt=request.headers.get("authorization")||"",key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(jwt)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))return output({error:"login_required"},401,origin);
 try{
  const user=await remote(DB_ORIGIN+"/auth/v1/user",jwt,key);
  if(!DOH_UUID.test(user?.id||""))return output({error:"login_required"},401,origin);
  const entitled=await remote(DB_ORIGIN+"/rest/v1/rpc/radar_current_user_entitled",jwt,key);
  if(entitled!==true)return output({error:"subscription_required"},403,origin);
  const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id,owner_id,host,dns_enabled,monitoring_paused&id=eq."+id+"&owner_id=eq."+user.id,jwt,key);
  if(!Array.isArray(owned)||owned.length!==1||owned[0].owner_id!==user.id)return output({error:"server_not_authorized"},403,origin);
  const host=dohHost(owned[0].host);
  if(!host||owned[0].dns_enabled!==true||owned[0].monitoring_paused===true)return output({state:"paused",items:[]},200,origin);
  const target=await env.DNS_DB.prepare("SELECT host,active,updated_at_ms FROM dns_targets WHERE server_id=?").bind(id).first();
  if(!target||target.active!==1||dohHost(target.host)!==host||Date.now()-Number(target.updated_at_ms)>180000)return output({state:"pending",items:[]},200,origin);
  const rows=await env.DNS_DB.prepare("SELECT checked_ms,location,dns_status,dns_ms,tcp_ms,http_status,http_ms,container_status,edge_status,edge_ms,comparison,error FROM dual_check_samples WHERE server_id=? AND checked_ms>=? ORDER BY checked_ms DESC LIMIT 40").bind(id,Date.now()-86400000).all();
  const items=(rows.results||[]).map(r=>({checkedAt:new Date(r.checked_ms).toISOString(),location:r.location,dnsStatus:r.dns_status,dnsMs:r.dns_ms,tcpMs:r.tcp_ms,httpStatus:r.http_status,httpMs:r.http_ms,status:r.container_status,edgeStatus:r.edge_status,edgeAt:r.edge_ms?new Date(r.edge_ms).toISOString():null,comparison:r.comparison}));
  return output({state:items.length&&Date.now()-Date.parse(items[0].checkedAt)<=600000?"available":items.length?"stale":"pending",items},200,origin);
 }catch{return output({error:"dual_check_unavailable"},503,origin);}
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get("origin")||"";
  if(origin&&!ORIGINS.has(origin))return output({error:"origin_denied"},403,origin);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
  if(url.pathname==="/health"&&request.method==="GET")return output({ok:true,service:"stream_monitor_dns"},200,origin);
  if(url.pathname==="/v1/admin/radar"&&request.method==="GET")return radarAdminData(request,env,origin);
  if(url.pathname==="/v1/radar/dns"&&request.method==="GET")return radarResellerData(request,env,origin);
  if(url.pathname==="/v1/radar/mine"&&request.method==="GET")return radarResellerMine(request,env,origin);
  if(url.pathname==="/v1/radar/doh/compare"&&request.method==="POST")return radarDohCompare(request,env,origin);
  if(url.pathname==="/v1/history/ping"&&request.method==="GET")return pingHistory(request,env,origin);
  if(url.pathname==="/v1/history/dual"&&request.method==="GET")return dualCheckHistory(request,env,origin);
  if(url.pathname==="/v1/diagnosis"&&request.method==="GET")return monitorDiagnosis(request,env,origin);
  const isHttp=url.pathname==="/v1/history/http";
  if((url.pathname!=="/v1/history"&&!isHttp)||request.method!=="GET")return output({error:"not_found"},404,origin);
  const serverId=url.searchParams.get("serverId")||"";
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(serverId))
   return output({error:"invalid_server_id"},400,origin);
  const jwt=request.headers.get("authorization")||"";
  const key=request.headers.get("x-sm-public-key")||"";
  if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(jwt)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))
   return output({error:"login_required"},401,origin);
  try {
   const user=await remote(DB_ORIGIN+"/auth/v1/user",jwt,key);
   if(!/^[a-f0-9-]{36}$/i.test(user?.id||""))return output({error:"login_required"},401,origin);
   const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id&id=eq."+serverId,jwt,key);
   if(!Array.isArray(owned)||owned.length!==1||owned[0]?.id!==serverId)
    return output({error:"not_authorized_for_server"},403,origin);
   const result=await env.DNS_DB.prepare(isHttp
     ? "SELECT checked_at_ms,status,latency_ms,http_status FROM edge_http_samples WHERE server_id=? ORDER BY checked_at_ms DESC LIMIT 40"
     : "SELECT checked_at_ms,status,avg_response_ms FROM dns_samples WHERE server_id=? ORDER BY checked_at_ms DESC LIMIT 40").bind(serverId).all();
   const rows=(result.results||[]).reverse().map(r=>({
    status:r.status==="ok"?"up":r.status==="down"?"down":r.status==="degraded"?"degraded":"unknown",
    checked_at:new Date(r.checked_at_ms).toISOString(),
    latency_ms:isHttp?(r.latency_ms===null?null:Number(r.latency_ms)):(Number.isFinite(Number(r.avg_response_ms))&&r.avg_response_ms!==null?Number(r.avg_response_ms):null)
   }));
   return output({source:isHttp?"HTTP":"DNS",items:rows},200,origin);
  }catch(e){return output({error:"history_temporarily_unavailable"},503,origin)}
 }
};