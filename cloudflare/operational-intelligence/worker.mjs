/**
 * Stream Monitor Operations Intelligence — private Cloudflare worker.
 *
 * Current live behavior: read official public Statuspage summaries on a schedule,
 * keep minimal status aggregates in isolated D1. No notifications or customer data.
 * Optional signed heartbeats are fail-closed until OPS_HEARTBEAT_SECRET is configured.
 * RIPEstat/IODA integrations are intentionally absent pending commercial authorization.
 */
const PROVIDERS=[
  ["cloudflare","https://www.cloudflarestatus.com/api/v2/summary.json"],
  ["mercadopago","https://status.mercadopago.com/api/v2/summary.json"],
  ["github","https://www.githubstatus.com/api/v2/summary.json"],
];
const VALID_STATUS=new Set(["none","minor","major","critical"]);
const VALID_JOBS=new Set(["dns-monitor","http-monitor","billing-cycle","telegram-delivery"]);
const RETENTION_MS=14*86400000;
const json=(body,status=200)=>new Response(JSON.stringify(body),{
  status,headers:{"content-type":"application/json;charset=utf-8","cache-control":"no-store",
    "x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-robots-tag":"noindex,nofollow"},
});
const h=(x)=>[...new Uint8Array(x)].map(b=>b.toString(16).padStart(2,"0")).join("");
async function fetchStatus(id,url){
  try{
    const response=await fetch(url,{method:"GET",redirect:"error",
      headers:{"accept":"application/json","user-agent":"StreamMonitor-OperationalIntelligence/1.0"},
      signal:AbortSignal.timeout(7000)});
    if(!response.ok || !(response.headers.get("content-type")||"").includes("json"))
      throw Error("provider_unavailable");
    if(Number(response.headers.get("content-length")||0)>300000)throw Error("provider_size");
    const body=await response.text();
    if(body.length>300000)throw Error("provider_size");
    const p=JSON.parse(body);
    const indicator=String(p?.status?.indicator||"unknown");
    return {id,indicator:VALID_STATUS.has(indicator)?indicator:"unknown",
      unresolved_count:Array.isArray(p?.incidents)?p.incidents.filter(i=>i?.status!=="resolved").length:0,
      error:null};
  }catch{return {id,indicator:"unknown",unresolved_count:0,error:"provider_unavailable"};}
}
async function snapshot(env,now=Date.now()){
  if(!env.OPS_DB)throw Error("operations_db_not_bound");
  const bucket=Math.floor(now/1200000)*1200000;
  const results=await Promise.all(PROVIDERS.map(([id,url])=>fetchStatus(id,url)));
  await env.OPS_DB.batch(results.map(x=>env.OPS_DB.prepare(
    "INSERT INTO ops_supplier_status_samples(provider_id,bucket_start_ms,indicator,unresolved_count,checked_at_ms,observation_error) "+
    "VALUES(?,?,?,?,?,?) ON CONFLICT(provider_id,bucket_start_ms) DO UPDATE SET "+
    "indicator=excluded.indicator,unresolved_count=excluded.unresolved_count,"+
    "checked_at_ms=excluded.checked_at_ms,observation_error=excluded.observation_error"
  ).bind(x.id,bucket,x.indicator,x.unresolved_count,now,x.error)));
  await env.OPS_DB.prepare("DELETE FROM ops_supplier_status_samples WHERE checked_at_ms<?")
    .bind(now-RETENTION_MS).run();
  return {sources:results.length,unknown:results.filter(x=>x.indicator==="unknown").length};
}
async function authenticatedHeartbeat(request,env){
  if(!env.OPS_DB||!env.OPS_HEARTBEAT_SECRET) return json({ok:false,error:"not_configured"},503);
  if(Number(request.headers.get("content-length")||0)>850)
    return json({ok:false,error:"request_too_large"},413);
  const raw=await request.text();
  if(raw.length>850)return json({ok:false,error:"request_too_large"},413);
  let data;
  try{data=JSON.parse(raw)}catch{return json({ok:false,error:"bad_request"},400)}
  const id=String(data?.jobId||"");
  const stamp=Number(data?.timestampMs);
  const nonce=String(data?.nonce||"");
  const signature=String(request.headers.get("x-ops-signature")||"");
  if(!VALID_JOBS.has(id)||!Number.isSafeInteger(stamp)||Math.abs(Date.now()-stamp)>120000||
    !/^[a-f0-9]{24,64}$/i.test(nonce)||!/^[a-f0-9]{64}$/i.test(signature))
    return json({ok:false,error:"unauthorized"},401);
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.OPS_HEARTBEAT_SECRET),
    {name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const bytes=Uint8Array.from(signature.match(/../g),v=>parseInt(v,16));
  const signed=new TextEncoder().encode(id+"\n"+stamp+"\n"+nonce);
  if(!await crypto.subtle.verify("HMAC",key,bytes,signed))
    return json({ok:false,error:"unauthorized"},401);
  // No arbitrary IDs can be registered by a caller: an admin must enable the known job first.
  const row=await env.OPS_DB.prepare(
    "SELECT job_id,enabled FROM ops_heartbeat_jobs WHERE job_id=?"
  ).bind(id).first();
  if(!row||row.enabled!==1)return json({ok:false,error:"job_not_enabled"},403);
  const now=Date.now();
  try{
    await env.OPS_DB.batch([
      env.OPS_DB.prepare("INSERT INTO ops_heartbeat_nonces(nonce,job_id,seen_ms) VALUES(?,?,?)")
        .bind(nonce,id,now),
      env.OPS_DB.prepare("UPDATE ops_heartbeat_jobs SET last_seen_ms=?,last_status='received',updated_at_ms=? WHERE job_id=? AND enabled=1")
        .bind(now,now,id),
    ]);
  }catch{return json({ok:false,error:"duplicate_or_storage_error"},409);}
  return json({ok:true,received:true});
}
export default {
  async scheduled(event,env,ctx){
    ctx.waitUntil(snapshot(env).catch(e=>console.error("ops_supplier_snapshot_failed",String(e?.message||"error").slice(0,80))));
  },
  async fetch(request,env){
    const url=new URL(request.url);
    if(request.method==="GET"&&url.pathname==="/__health")
      return json({ok:true,mode:"isolated_status_samples",no_customer_data:true,
        delivery_enabled:false,external_bgp_enabled:false});
    if(request.method==="POST"&&url.pathname==="/internal/heartbeat")
      return authenticatedHeartbeat(request,env);
    return json({ok:false,error:"not_found"},404);
  }
};
