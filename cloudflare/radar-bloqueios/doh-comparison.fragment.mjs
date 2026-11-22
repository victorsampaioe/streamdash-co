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
