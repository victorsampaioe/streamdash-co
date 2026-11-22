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
    const owned=await remote(DB_ORIGIN+"/rest/v1/servers?select=id&id=eq."+serverId,auth,key);
    if(!Array.isArray(owned) || owned.length!==1 || owned[0].id!==serverId)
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
