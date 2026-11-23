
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
