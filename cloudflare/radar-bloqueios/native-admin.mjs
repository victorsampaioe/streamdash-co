// Native Cloudflare staging admin radar. Read-only, no origin auth or credentials.
const output=(body,status)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});
function safeRadarDocumentUrl(value){
 try{
  if(typeof value!=="string"||!value)return null;
  const url=new URL(value);
  if(url.protocol!=="https:"||url.username||url.password)return null;
  url.search="";url.hash="";
  return url.href;
 }catch{return null;}
}

export async function nativeRadarAdmin(request,env,url){
 if(request.method!=="GET")return output({error:"method_not_allowed"},405);
 if(url.search)return output({error:"invalid_query"},400);
 if(!env.CORE)return output({error:"backend_unavailable"},503);
 try{
 const headers={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const session=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers}));
 if(!session.ok)return output({error:"authentication_required"},session.status===401?401:503);
 const s=await session.json();
 if(typeof s?.user?.id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.user.id)||!Array.isArray(s.roles)||!s.roles.includes("admin"))return output({error:"administrator_only"},403);
 const access=await env.CORE.fetch(new Request(new URL("/v1/account/access",url.origin),{headers}));
 if(!access.ok)return output({error:"access_unavailable"},503);
 const a=await access.json();
 if(a?.ok!==true||a.mode!=="STAGING_READ_ONLY"||a.authoritative!==false)return output({error:"access_unavailable"},503);
 if(a.state!=="admin")return output({error:"administrator_only"},403);
  if(!env.DNS_DB)return output({error:"radar_unavailable"},503);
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
  if([states,transitions,control,sources,evidence,runs,outbox,dohChecks].some(r=>r?.success!==true||!Array.isArray(r.results)))return output({error:"radar_unavailable"},503);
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
   const fresh=Number.isSafeInteger(r.last_checked_ms)&&r.last_checked_ms<=Date.now()&&r.last_checked_ms>=Date.now()-20*60000;
   const status=fresh&&allowedStatuses.has(r.status)?r.status:"unknown";
   return {
     id:r.server_id,
     name:r.host,
     host:r.host,
     status,
     confidence:fresh&&["low","medium","high"].includes(r.confidence)?r.confidence:"low",
     identifiedAt:Number.isFinite(r.first_identified_ms)?new Date(r.first_identified_ms).toISOString():null,
     lastCheckedAt:Number.isFinite(r.last_checked_ms)?new Date(r.last_checked_ms).toISOString():null,
     regions:Array.isArray(tech.regions)?tech.regions.filter(x=>typeof x==="string").slice(0,8):[],
     technicalSummary:fresh?(descriptions[r.reason_code]||"Aguardando verificação técnica suficiente."):"Sem verificação recente suficiente.",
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
  },200);
 }catch{return output({error:"radar_admin_temporarily_unavailable"},503)}
}
