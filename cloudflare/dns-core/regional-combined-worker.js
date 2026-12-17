/**
 * Stream Monitor: independent, low-cost Cloudflare edge probe.
 * Cloudflare cron does NOT guarantee physical São Paulo placement.
 * Independent probe with ECDSA signature; no IPTV credentials in this runtime.
 *
 * Env: ENDPOINT_BASE, REGION_CODE and one Cloudflare secret binding:
 * REGION_WORKER_SECRET (same existing Lovable environment value) OR
 * SIGNING_KEY_JWK (private ECDSA key; public JWK in Lovable app_settings).
 * Cron: every minute; 30 rotating HTTP targets, 1 targets call, 1 report call.
 */
import { recordSample } from "./monitor-store.mjs";
import { targetLanes } from "./monitor-state.mjs";

import { mirrorHttpReport } from "./edge-http-sample-mirror.mjs";
import { mirrorSignedTargets } from "./edge-target-mirror.mjs";

const MAX_TARGETS = 30;
const CONCURRENCY = 5;
const TIMEOUT = 6500;

async function signatureHeaders(env, message) {
  // Support asymmetric key-pair signing and the existing shared regional
  // secret. Neither secret is ever bundled into source code.
  const bytes = new TextEncoder().encode(message);
  if (env.SIGNING_KEY_JWK) {
    const key = await crypto.subtle.importKey("jwk", JSON.parse(env.SIGNING_KEY_JWK),
      { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, bytes);
    return { "x-cf-signature": [...new Uint8Array(signature)]
      .map(b => b.toString(16).padStart(2, "0")).join("") };
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.REGION_WORKER_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, bytes);
  return { "x-signature": [...new Uint8Array(signature)]
    .map(b => b.toString(16).padStart(2, "0")).join("") };
}

function config(env) {
  if (!env.ENDPOINT_BASE || !(env.SIGNING_KEY_JWK || env.REGION_WORKER_SECRET) || !env.REGION_CODE)
    throw new Error("Worker configuration incomplete");
  if (new URL(env.ENDPOINT_BASE).protocol !== "https:") throw new Error("HTTPS required");
}

async function jsonOrFail(res) {
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(`HTTP ${res.status}`);
  return body;
}

async function getTargets(env) {
  // Subscription eligibility must be confirmed for each cycle, including queued jobs.
  const response = await jsonOrFail(await fetch(`${env.ENDPOINT_BASE}/api/public/regions/targets`, {
    headers: await signatureHeaders(env, "targets"), cache:"no-store",
    signal: AbortSignal.timeout(TIMEOUT),
  }));
  if (!Array.isArray(response.targets) || response.targets.length > 3000 || response.count !== response.targets.length)
    throw new Error("invalid_http_inventory");
  return response.targets;
}

function safeUrl(host) {
  const raw = String(host ?? "").trim();
  // Accept domains, IPv4, optional explicit port; never credentials or paths.
  if (!/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(raw)) return null;
  let url; try { url = new URL("http://" + raw + "/"); } catch { return null; }
  if (url.username || url.password) return null;
  const h = url.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") ||
      /^(127|0|10|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\./.test(h)) return null;
  if (![80,8080,8000,8880,2052,2082,2086,2095].includes(Number(url.port || "80"))) return null;
  return url.toString();
}

async function check(target, region) {
  const started = Date.now();
  let status = "unknown", http_status = null, error = null;
  const url = safeUrl(target.host);
  if (!url) {
    return { server_id: target.server_id, region_code: region, status,
      latency_ms: 0, http_status, error: "Endereço não suportado pelo Worker",
      source: "worker" };
  }
  try {
    const initial=new URL(url);
    const signal=AbortSignal.timeout(TIMEOUT);
    let current=initial, hops=0;
    for(;;){
      const res=await fetch(current.toString(),{
        method:"GET",redirect:"manual",signal,
        headers:{"user-agent":"StreamMonitor-CF-Edge/1.0"},
        cf:{cacheTtl:0,cacheEverything:false}
      });
      http_status=res.status;
      const location=res.headers.get("location");
      if(res.body)await res.body.cancel().catch(()=>{});
      if(http_status>=300&&http_status<400){
        let next=null;
        try{if(location)next=new URL(location,current);}catch{}
        // Never follow a redirect to a different hostname or unapproved port.
        // Only validate a same-host HTTP/HTTPS endpoint; do not send credentials.
        const permitted=next&&next.hostname===initial.hostname&&!next.username&&!next.password&&
          (next.protocol==="https:"?Number(next.port||443)===443:
           next.protocol==="http:"&&Number(next.port||80)===Number(initial.port||80))&&
          !(current.protocol==="https:"&&next.protocol!=="https:");
        if(!permitted||hops>=2||next.href===current.href){
          status="degraded";error="Redirecionamento HTTP sem destino validado";break;
        }
        current=next;hops++;continue;
      }
      const elapsed=Date.now()-started;
      status=http_status>=200&&http_status<300?elapsed>3000?"degraded":"up":
        [401,403,404,429].includes(http_status)?"degraded":http_status>=500?"down":"unknown";
      break;
    }
  } catch (e) {
    status = "unknown";
    error = e?.name === "TimeoutError" ? "Timeout de conexão" : "Falha de conexão HTTP";
  }
  return { server_id: target.server_id, region_code: region, status,
    http_status, latency_ms: Date.now() - started, error, source: "worker" };
}

async function pool(targets, region) {
  const result = new Array(targets.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, async () => {
    for (;;) {
      const i = cursor++;
      if (i >= targets.length) return;
      result[i] = await check(targets[i], region);
    }
  }));
  return result;
}


/**
 * Fair HTTP probe scheduling:
 * - Up to 27 oldest checked / never-checked targets
 * - At least 3 stable rotating targets for eventual progress even if reports fail
 * - No simultaneous target duplication, no private IPTV credentials
 *
 * `last_checked_at` is sourced from the signed inventory; the origin remains the
 * only authoritative writer of health and incident transitions.
 */
export function selectHttpTargets(all, now=Date.now(), maxTargets=MAX_TARGETS) {
  if (!Array.isArray(all) || maxTargets <= 0) return [];
  if (all.length <= maxTargets) return [...all];
  const stamp = t => {
    const date = t?.last_checked_at ? Date.parse(t.last_checked_at) : NaN;
    return Number.isFinite(date) ? date : 0;
  };
  const byId = (a,b) => String(a.server_id).localeCompare(String(b.server_id));
  const oldest = [...all].sort((a,b) => stamp(a)-stamp(b) || byId(a,b));
  const rotatingSlots = Math.min(3, Math.max(1, Math.floor(maxTargets/6)));
  const priority = oldest.slice(0,maxTargets-rotatingSlots);
  const used = new Set(priority.map(x => x.server_id));
  // The rotation uses the unchanged complete inventory, not an array
  // shortened by dynamic priority selections (which caused repeated gaps).
  const fixed = [...all].sort(byId);
  const start = (Math.floor(now/60000)*rotatingSlots) % fixed.length;
  const rest = [];
  for (let i=0;i<fixed.length && rest.length<rotatingSlots;i++){
    const item = fixed[(start+i)%fixed.length];
    if (!used.has(item.server_id)){rest.push(item);used.add(item.server_id);}
  }
  return [...priority,...rest];
}

async function tick(env) {
  config(env);
  const all = await getTargets(env);
  if (!Array.isArray(all)) throw new Error("Invalid target list");
  if (all.length === 0) {
    return { ok: true, targets: 0, checked: 0, reported: 0 };
  }
  if (all.isCloudflareMirror) {
    // No Telegram priority jobs or source status transitions during origin outages.
    return reportHttpTargets(env, selectHttpTargets(all, Date.now(), MAX_TARGETS), true);
  }
  // D1 guard is opt-in until schema and public-state handoff are verified.
  if (env.MONITOR_GUARD_MODE === "shadow" && env.DNS_DB) {
    const rows = await env.DNS_DB.prepare("SELECT server_id,state_json FROM monitor_state WHERE json_extract(state_json,'$.incident.id') IS NOT NULL").all();
    const priority = new Set((rows.results ?? []).map(row => row.server_id));
    const lanes = targetLanes(all.map(t => ({ ...t, priority: priority.has(t.server_id) })), Math.floor(Date.now() / 60000), MAX_TARGETS);
    if (lanes.priority.length && !env.TELEGRAM_DELIVERY_QUEUE) throw new Error("monitor_priority_queue_missing");
    for (let i = 0; i < lanes.priority.length; i += 5) {
      await env.TELEGRAM_DELIVERY_QUEUE.send({ action: "monitor-priority", id: crypto.randomUUID(), ts: Date.now(), targets: lanes.priority.slice(i, i + 5) });
    }
    return reportHttpTargets(env, lanes.normal);
  }
  // Oldest HTTP result always wins. A position-based modulo slice may skip
  // servers when the overdue priority lane changes length between minutes.
  // Keep a small independent ID-rotation lane so a permanently unreportable
  // target cannot occupy the whole budget and starve healthy targets.
  const targets = selectHttpTargets(all, Date.now(), MAX_TARGETS);
  return reportHttpTargets(env, targets);
}

// Owner-requested per-server tolerance: these origins intermittently close
// connections coming from Cloudflare's network (HTTP 52x) while serving real
// users normally. A 52x is not counted as a failure while the same server
// answered 2xx in the last 10 minutes; ten minutes with no 2xx is still an
// outage. Raw samples (with the real status) are mirrored before this step.
const FLAP_TOLERANT=new Set([
 "9d76c4b8-9c7c-446c-a37c-f394ea712747", // PULSE (top.log.br) — pedido do administrador, 09/12
]);
async function tolerateEdgeFlaps(env,reports){
 const hit=reports.filter(r=>FLAP_TOLERANT.has(r.server_id));
 if(!hit.length||!env.DNS_DB)return reports;
 let ok;
 try{
  const q=await env.DNS_DB.prepare("SELECT DISTINCT server_id FROM edge_http_samples WHERE server_id IN (SELECT value FROM json_each(?)) AND region_code=? AND http_status>=200 AND http_status<300 AND checked_at_ms>=?").bind(JSON.stringify(hit.map(r=>r.server_id)),env.REGION_CODE,Date.now()-10*60000).all();
  ok=new Set((q.results||[]).map(r=>r.server_id));
 }catch{return reports;}
 return reports.map(r=>{
  if(!FLAP_TOLERANT.has(r.server_id))return r;
  const good=r.http_status>=200&&r.http_status<300;
  if(good)return {...r,status:"up",error:null};
  if(ok.has(r.server_id)&&r.http_status>=520&&r.http_status<=527)
   return {...r,status:"up",http_status:200,error:null,details:{...(r.details||{}),flap_tolerated:true,raw_http_status:r.http_status}};
  return r;
 });
}

async function stabilizeHttpRecovery(env,reports){
 // Raw samples are stored first. Only confirmation sent to the reconciler is gated.
 // Six consecutive minute buckets, spanning at least five minutes, qualify as stable.
 const ups=reports.filter(r=>r.status==="up"&&!FLAP_TOLERANT.has(r.server_id));
 if(!ups.length||!env.DNS_DB)return reports;
 const now=Date.now(),ids=ups.map(r=>r.server_id);
 let rows;
 try{
  const q=await env.DNS_DB.prepare("SELECT server_id,checked_at_ms/60000 AS minute,MIN(checked_at_ms) AS first_ms,MAX(checked_at_ms) AS last_ms,MIN(CASE WHEN status='up' AND http_status>=200 AND http_status<300 THEN 1 ELSE 0 END) AS healthy FROM edge_http_samples WHERE server_id IN (SELECT value FROM json_each(?)) AND region_code=? AND checked_at_ms>=? GROUP BY server_id,minute ORDER BY server_id,minute DESC").bind(JSON.stringify(ids),env.REGION_CODE,now-8*60000).all();
  rows=q.results||[];
 }catch{return reports.map(r=>r.status==="up"?{...r,status:"degraded",error:"Resposta HTTP recebida; confirmação de estabilidade pendente"}:r);}
 const byId=new Map();
 for(const row of rows){if(!byId.has(row.server_id))byId.set(row.server_id,[]);byId.get(row.server_id).push(row);}
 return reports.map(r=>{
  if(r.status!=="up"||FLAP_TOLERANT.has(r.server_id))return r;
  const latest=(byId.get(r.server_id)||[]).slice(0,7);
  let good=[];
  for(const s of latest){
   if(s.healthy!==1||(good.length&&Number(good[good.length-1].minute)-Number(s.minute)!==1))break;
   good.push(s);
  }
  const stable=good.length>=6&&now-Number(good[0].last_ms)<90000&&Number(good[0].last_ms)-Number(good[good.length-1].first_ms)>=300000;
  return stable?r:{...r,status:"degraded",error:"HTTP respondeu; aguardando 5 minutos de estabilidade contínua",details:{...(r.details||{}),raw_status:"up",recovery_confirmation:"pending"}};
 });
}

async function reportHttpTargets(env, targets, localOnly=false) {
  if (!targets.length) return { ok: true, checked: 0 };
  const reports = await pool(targets, env.REGION_CODE);
  // Keep independent first-party HTTP evidence available for the Radar even
  // when the authoritative source report succeeds. Never send customer alerts
  // or change the source health status from this shadow record.
  if (!localOnly && env.DNS_DB) {
    try {
      const mirror = await mirrorHttpReport(env.DNS_DB, reports, Date.now());
      if (mirror?.skipped) console.warn("edge_http_shadow_skipped", mirror.skipped);
    } catch (error) {
      // Shadow storage failure must never interrupt the authoritative monitor.
      console.warn("edge_http_shadow_failed", String(error?.message || "storage").slice(0,100));
    }
  }
  if (localOnly) {
    // Store raw observations in D1; do not send notifications or update
    // customer-visible status until the authoritative backend is available.
    if (!env.DNS_DB) throw new Error("dns_db_missing");
    const observedAt = Date.now();
    const valid = reports.filter(r => ["up","down","degraded","unknown","pending"].includes(r.status));
    const statements = valid.map(r => env.DNS_DB.prepare(
      "INSERT OR IGNORE INTO edge_http_samples(server_id,region_code,checked_at_ms,status,http_status,latency_ms,source) VALUES(?,?,?,?,?,?,'regional_cloudflare')"
    ).bind(r.server_id, r.region_code, observedAt, r.status, r.http_status, r.latency_ms));
    for (let i=0; i<statements.length; i+=30) await env.DNS_DB.batch(statements.slice(i,i+30));
    return {ok:true,checked:valid.length,reported:0,mode:"CLOUDFLARE_LOCAL_ONLY"};
  }
  if (env.MONITOR_GUARD_MODE === "shadow" && env.DNS_DB) {
    for (const report of reports) await recordSample(env.DNS_DB, report.server_id, {
      kind: "http", at: Date.now(), proofs: [{ source: env.REGION_CODE,
        verdict: report.status === "up" ? "ok" : report.status === "down" ? "down" : "unknown" }]
    });
  }
  const confirmedReports = await stabilizeHttpRecovery(env,await tolerateEdgeFlaps(env,reports));
  const body = JSON.stringify({ reports:confirmedReports });
  const authHeaders = await signatureHeaders(env, body);
  const reply = await jsonOrFail(await fetch(`${env.ENDPOINT_BASE}/api/public/regions/report`, {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders },
    body, signal: AbortSignal.timeout(15000),
  }));
  return { ok: true, checked: targets.length, reported: reply.inserted ?? 0 };
}

const regionalWorker = {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(tick(env).then(result => console.log("monitor tick", result))
      .catch(e => console.error("monitor tick failed", String(e?.message ?? e))));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return Response.json({
      service: "Stream Monitor Cloudflare Edge", region: env.REGION_CODE ?? "unconfigured",
      location: "Cloudflare edge (not guaranteed São Paulo)", configured: !!(env.SIGNING_KEY_JWK || env.REGION_WORKER_SECRET),
    });
    // Only scheduled cron can initiate probes, never an anonymous HTTP caller.
    return new Response("Not found", { status: 404 });
  },
};

// Independently scheduled DNS-over-HTTPS engine (shadow mode until verified).
/**
 * Stream Monitor DNS Core — Cloudflare Workers + Cron + D1.
 * All DNS-over-HTTPS probes happen on Cloudflare, never on the UI/host.
 * The existing application is temporarily the authoritative state/Telegram
 * writer; its legacy DNS cron stays on until these reports are verified.
 * No IPTV credentials and no plaintext API tokens in source/D1.
 */
const ORIGIN="https://streammonitor.site";
// Capacity step: double DNS coverage while preserving the per-cycle signed entitlement check.
const MAX_NORMAL=64,MAX_PRIORITY=16,MAX_THIRD=20;
const DNS_TIMEOUT_MS=5500,HTTP_TIMEOUT_MS=18000;
const RESOLVERS=[
  {code:"cloudflare",base:"https://cloudflare-dns.com/dns-query"},
  {code:"google",base:"https://dns.google/resolve"},
  {code:"adguard",base:"https://dns.adguard-dns.com/resolve"},
];
const validIpv4=ip=>typeof ip==="string"&&/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)
  &&ip.split(".").every(s=>Number(s)>=0&&Number(s)<=255);
function hostName(raw){
  const host=String(raw??"").trim().toLowerCase().replace(/^https?:\/\//,"")
    .split("/")[0].replace(/:\d+$/,"").replace(/\.$/,"");
  if(host.length>253||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(host))return null;
  if(host.endsWith(".local")||host.endsWith(".internal")||host==="localhost")return null;
  if(validIpv4(host))return null; // An IP literal isn't a DNS A-record query.
  return host;
}
async function api(env,path,method="GET",payload){
  const raw=payload===undefined?undefined:JSON.stringify(payload);
  const headers=await signatureHeaders(env,raw??"dns-targets");
  if(raw!==undefined)headers["content-type"]="application/json";
  const response=await fetch(ORIGIN+path,{method,headers,body:raw,
    cache:"no-store",signal:AbortSignal.timeout(HTTP_TIMEOUT_MS)});
  if(!response.ok)throw new Error("origin_http_"+response.status);
  const data=await response.json();
  if(!data||data.ok!==true)throw new Error("origin_invalid_response");
  return data;
}
async function readMeta(env,key){
  const r=await env.DNS_DB.prepare("SELECT value FROM dns_worker_meta WHERE key=?").bind(key).first();
  return r?.value??null;
}
async function putMeta(env,key,value){
  await env.DNS_DB.prepare("INSERT INTO dns_worker_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key,String(value)).run();
}
async function sha256(text){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function inventory(env){
  // Never use a stale cached/mirrored list to probe accounts whose license may have expired.
  const response=await api(env,"/api/public/edge-dns/targets");
  const source=response.targets;
  if(!Array.isArray(source)||source.length>3000||response.count!==source.length)throw Error("invalid_inventory");
  const dedup=new Map();
  for(const t of source){
    if(!hostName(t.host)||!/^[-a-f0-9]{36}$/i.test(String(t.server_id)))continue;
    dedup.set(t.server_id,{server_id:t.server_id,host:t.host,status:["online","unstable","offline"].includes(t.dns_status)?t.dns_status:"unknown"});
  }
  const targets=[...dedup.values()].sort((a,b)=>a.server_id.localeCompare(b.server_id));
  const digest=await sha256(targets.map(t=>[t.server_id,t.host,t.status].join("|")).join("\n"));
  const ms=Date.now();
  // Preserve eligibility checks every cycle; refresh unchanged rows at most every 90s.
  // The evidence readers require inventory freshness within 180s. Changes and reactivation remain immediate.
  await env.DNS_DB.batch([
    env.DNS_DB.prepare("INSERT INTO dns_targets(server_id,host,source_status,updated_at_ms,active) SELECT json_extract(value,'$.server_id'),json_extract(value,'$.host'),json_extract(value,'$.status'),?,1 FROM json_each(?) WHERE true ON CONFLICT(server_id) DO UPDATE SET host=excluded.host,source_status=excluded.source_status,updated_at_ms=excluded.updated_at_ms,active=1 WHERE dns_targets.host IS NOT excluded.host OR dns_targets.source_status IS NOT excluded.source_status OR dns_targets.active IS NOT 1 OR dns_targets.updated_at_ms IS NULL OR dns_targets.updated_at_ms<=excluded.updated_at_ms-90000").bind(ms,JSON.stringify(targets)),
    env.DNS_DB.prepare("UPDATE dns_targets SET active=0 WHERE active=1 AND server_id NOT IN (SELECT json_extract(value,'$.server_id') FROM json_each(?))").bind(JSON.stringify(targets))
  ]);
  await putMeta(env,"inventory_hash",digest);
  await putMeta(env,"last_inventory_success",ms);
  const rows=await env.DNS_DB.prepare("SELECT t.server_id,t.host,t.source_status,c.checked_at_ms,c.status AS last_status FROM dns_targets t LEFT JOIN dns_current c ON c.server_id=t.server_id WHERE t.active=1").all();
  if(!rows.success||!Array.isArray(rows.results)||rows.results.length!==targets.length)throw Error("inventory_incomplete");
  return {targets:rows.results,refreshed:true,fetchError:null,inventorySource:"signed_origin"};
}

async function resolveA(domain,resolver){
  const started=Date.now();
  const url=resolver.base+"?name="+encodeURIComponent(domain)+"&type=A";
  try{
    const res=await fetch(url,{
      headers:{"accept":"application/dns-json"},
      signal:AbortSignal.timeout(DNS_TIMEOUT_MS),cache:"no-store",
    });
    if(!res.ok)throw new Error("transport");
    const answer=await res.json();
    const ips=(Array.isArray(answer.Answer)?answer.Answer:[])
      .filter(a=>a.type===1&&validIpv4(a.data)).map(a=>a.data).slice(0,8);
    const ttls=(Array.isArray(answer.Answer)?answer.Answer:[])
      .filter(a=>a.type===1&&Number.isInteger(a.TTL)&&a.TTL>=0)
      .map(a=>a.TTL);
    return {code:resolver.code,ok:answer.Status===0&&ips.length>0,ips,
      response_ms:Date.now()-started,ttl:ttls.length?Math.min(...ttls):null,
      error:answer.Status===3?"nxdomain":answer.Status!==0?"dns_rcode_"+answer.Status:ips.length?"": "no_a_record"};
  }catch(e){
    return {code:resolver.code,ok:false,ips:[],response_ms:Date.now()-started,ttl:null,
      error:"transport_error"};
  }
}
async function checkOne(target,thirdBudget){
  const host=hostName(target.host);
  const checked_at=new Date().toISOString();
  if(!host)return {server_id:target.server_id,host:target.host,checked_at,status:"unknown",resolvers:[
    {code:"cloudflare",ok:false,ips:[],response_ms:0,ttl:null,error:"invalid_host"},
    {code:"google",ok:false,ips:[],response_ms:0,ttl:null,error:"invalid_host"}]};
  const first=await Promise.all([resolveA(host,RESOLVERS[0]),resolveA(host,RESOLVERS[1])]);
  const maybeThird=target.source_status==="offline"||target.source_status==="unstable"
    ||first.some(x=>!x.ok);
  // Reserve third-resolver slots to stay inside Workers' subrequest budget.
  if(maybeThird&&thirdBudget.left>0){
    thirdBudget.left--;
    first.push(await resolveA(host,RESOLVERS[2]));
  }
  const successful=first.filter(x=>x.ok).length;
  const transport=first.filter(x=>x.error==="transport_error").length;
  let status=successful===first.length?"ok":successful===0?"down":"degraded";
  if(transport>=2||(successful===0&&first.length<3))status="unknown";
  return {server_id:target.server_id,host:target.host,checked_at,status,resolvers:first,source_status:target.source_status};
}
function chooseTargets(rows){
  const ordered=[...rows].sort((a,b)=>{
    const x=Number(a.checked_at_ms??0),y=Number(b.checked_at_ms??0);
    return x-y||String(a.server_id).localeCompare(String(b.server_id));
  });
  const priority=ordered.filter(x=>x.source_status==="offline"||x.source_status==="unstable"||x.last_status==="down")
    .slice(0,MAX_PRIORITY);
  const picked=new Set(priority.map(x=>x.server_id));
  // Reserve normal slots even when many domains remain offline.
  const normal=ordered.filter(x=>!picked.has(x.server_id)
    &&x.source_status!=="offline"&&x.source_status!=="unstable"&&x.last_status!=="down").slice(0,MAX_NORMAL);
  const alreadyPicked=new Set([...priority,...normal].map(x=>x.server_id));
  // Previously, low-priority OFFLINE records could be excluded forever.
  // Always fill spare slots with the oldest unchecked records, even if down.
  const remaining=ordered.filter(x=>!alreadyPicked.has(x.server_id))
    .slice(0,MAX_NORMAL-normal.length);
  return [...priority,...normal,...remaining];
}
async function gather(targets){
  const checked=new Array(targets.length);
  let cursor=0;
  const budget={left:MAX_THIRD};
  await Promise.all(Array.from({length:Math.min(5,targets.length)},async()=>{
    for(;;){
      const idx=cursor++;
      if(idx>=targets.length)break;
      checked[idx]=await checkOne(targets[idx],budget);
    }
  }));
  return checked;
}
function decideDnsV2(check,history) {
  const at=Date.parse(check.checked_at),minute=Math.floor(at/60000);
  const unique=new Map(check.resolvers.map(r=>[r.code,r]));
  const values=[...unique.values()];
  const positive=values.filter(r=>r.ok&&Array.isArray(r.ips)&&r.ips.length>0).length;
  const negative=values.filter(r=>!r.ok&&r.error==="nxdomain").length;
  const uncertain=values.length-positive-negative;
  const raw=positive>=2&&positive===values.length?"ok":positive>0?"degraded":negative===3&&values.length===3?"down":"unknown";
  const row={minute,checked_at_ms:at,status:raw,positive,negative,uncertain};
  const ordered=history.filter(r=>r.minute<minute).sort((a,b)=>b.minute-a.minute);
  const prev=ordered[0];
  const contiguous=(a,b)=>Number(a.minute)-Number(b.minute)===1&&Number(a.checked_at_ms)-Number(b.checked_at_ms)>=30000&&Number(a.checked_at_ms)-Number(b.checked_at_ms)<=95000;
  let streak=[row];
  if(raw==="ok"&&positive>=3){
    for(const p of ordered){if(p.status!=="ok"||p.positive<3||!contiguous(streak[streak.length-1],p))break;streak.push(p);}
  }
  const span=at-Number(streak[streak.length-1].checked_at_ms);
  let forward="unknown",reason="insufficient_evidence";
  const needsRecovery=["offline","unstable"].includes(check.source_status)||ordered.some(p=>p.status==="down");
  if(history.some(r=>r.minute>=minute)){reason="duplicate_or_delayed";}
  else if(raw==="down"){
    if(prev&&prev.status==="down"&&prev.negative===3&&contiguous(row,prev)){forward="down";reason="confirmed_nxdomain";}
    else reason="awaiting_second_negative_minute";
  }else if(raw==="ok"){
    if(needsRecovery&&(positive<3||streak.length<6||span<300000))reason="awaiting_continuous_recovery";
    else {forward="ok";reason="verified_resolution";}
  }else if(raw==="degraded"){
    if(needsRecovery||positive<2)reason="partial_resolution_not_outage";
    else {forward="degraded";reason="partial_resolution";}
  }else reason=uncertain>0?"resolver_error_or_no_a_record":"insufficient_negative_consensus";
  return {row,forward,reason,healthy_minutes:raw==="ok"&&positive>=3?streak.length:0,healthy_span_ms:span};
}
async function keepResults(env,checks,sendReports=true,jobKey=null){
  if (env.MONITOR_GUARD_MODE === "shadow") {
    for (const check of checks) await recordSample(env.DNS_DB, check.server_id, {
      kind: "dns", at: Date.parse(check.checked_at), proofs: check.resolvers.map(r => ({
        source: r.code, verdict: r.ok ? "ok" : r.error === "transport_error" || r.error === "invalid_host" ? "unknown" : "down"
      }))
    });
  }
  const stmts=[],forwardChecks=[];
  const keys=[...new Map(checks.map(x=>{const host=hostName(x.host)||"";return [JSON.stringify([x.server_id,host]),{server_id:x.server_id,host}];})).values()];
  const cutoff=Date.now()-9*60000;
  const prior=await env.DNS_DB.prepare("SELECT e.server_id,e.host,e.minute,e.checked_at_ms,e.status,e.positive,e.negative,e.uncertain FROM json_each(?) j CROSS JOIN dns_evidence_v2 e ON e.server_id=json_extract(j.value,'$.server_id') AND e.host=json_extract(j.value,'$.host') AND e.minute>=? WHERE e.checked_at_ms>=?").bind(JSON.stringify(keys),Math.floor(cutoff/60000),cutoff).all();
  const byId=new Map();
  for(const row of prior.results||[]){if(!byId.has(row.server_id))byId.set(row.server_id,[]);byId.get(row.server_id).push(row);}
  // Stable two-resolver success is already represented in dns_samples and the current guard.
  // Restore that latest observation for duplicate detection and recovery continuity.
  const current=await env.DNS_DB.prepare("SELECT server_id,host,checked_at_ms,raw_status AS status,positive,negative,uncertain,forward_status,reason FROM dns_guard_v2_current WHERE server_id IN (SELECT json_extract(value,'$.server_id') FROM json_each(?))").bind(JSON.stringify(keys)).all();
  if(!prior.success||!current.success)throw Error("dns_evidence_read_failed");
  const currentById=new Map((current.results||[]).map(r=>[r.server_id,r]));
  for(const x of checks){
    const t=Date.parse(x.checked_at),host=hostName(x.host)||"";
    const history=(byId.get(x.server_id)||[]).filter(r=>r.host===host);
    const latest=currentById.get(x.server_id);
    const latestMinute=latest?.host===host?Math.floor(Number(latest.checked_at_ms)/60000):null;
    if(latestMinute!==null&&latest.checked_at_ms>=cutoff&&!history.some(r=>Number(r.minute)===latestMinute)){
      history.push({...latest,minute:latestMinute});
    }
    const d=decideDnsV2(x,history);
    x.status=d.row.status;
    if(d.forward!=="unknown")forwardChecks.push({...x,status:d.forward});
    // Ordinary verified online observations with two positive resolvers cannot
    // confirm an outage or contribute to the required three-resolver recovery streak.
    // Keep every raw observation in dns_samples, and keep all failure/recovery evidence.
    const redundantHealthy=x.source_status==="online"&&d.row.status==="ok"&&d.row.positive===2&&d.forward==="ok";
    if(host&&!redundantHealthy&&!history.some(r=>Number(r.minute)===d.row.minute))stmts.push(env.DNS_DB.prepare("INSERT OR IGNORE INTO dns_evidence_v2(server_id,host,minute,checked_at_ms,status,positive,negative,uncertain) VALUES(?,?,?,?,?,?,?,?)").bind(x.server_id,host,d.row.minute,t,d.row.status,d.row.positive,d.row.negative,d.row.uncertain));
    // A delayed or repeated observation must not replace the canonical current evidence.
    if(d.reason!=="duplicate_or_delayed")stmts.push(env.DNS_DB.prepare("INSERT INTO dns_guard_v2_current(server_id,host,checked_at_ms,raw_status,forward_status,reason,positive,negative,uncertain,healthy_minutes,healthy_span_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(server_id) DO UPDATE SET host=excluded.host,checked_at_ms=excluded.checked_at_ms,raw_status=excluded.raw_status,forward_status=excluded.forward_status,reason=excluded.reason,positive=excluded.positive,negative=excluded.negative,uncertain=excluded.uncertain,healthy_minutes=excluded.healthy_minutes,healthy_span_ms=excluded.healthy_span_ms WHERE excluded.checked_at_ms>dns_guard_v2_current.checked_at_ms").bind(x.server_id,host,t,d.row.status,d.forward,d.reason,d.row.positive,d.row.negative,d.row.uncertain,d.healthy_minutes,d.healthy_span_ms));
    const success=x.resolvers.filter(z=>z.ok).length;
    const times=x.resolvers.map(z=>z.response_ms).filter(v=>typeof v==="number");
    const average=times.length?Math.round(times.reduce((a,b)=>a+b,0)/times.length):null;
    const err=d.forward==="unknown"?d.reason:null;
    stmts.push(env.DNS_DB.prepare(
      "INSERT INTO dns_current(server_id,checked_at_ms,status,successes,resolvers,avg_response_ms,error_kind) VALUES(?,?,?,?,?,?,?) ON CONFLICT(server_id) DO UPDATE SET checked_at_ms=excluded.checked_at_ms,status=excluded.status,successes=excluded.successes,resolvers=excluded.resolvers,avg_response_ms=excluded.avg_response_ms,error_kind=excluded.error_kind WHERE excluded.checked_at_ms>dns_current.checked_at_ms"
    ).bind(x.server_id,t,x.status,success,x.resolvers.length,average,err));
    stmts.push(env.DNS_DB.prepare(
      "INSERT INTO dns_samples(server_id,checked_at_ms,status,successes,resolvers,avg_response_ms,error_kind) VALUES(?,?,?,?,?,?,?)"
    ).bind(x.server_id,t,x.status,success,x.resolvers.length,average,err));
  }
  // The authenticated report endpoint accepts at most 25 probes and applies
  // at most 20 in a pass. Split into 20-row durable chunks to avoid 400/429.
  // Never discard the batch if the app is briefly unavailable.
  if(sendReports) for(let i=0;i<forwardChecks.length;i+=20){
    const batch={checks:forwardChecks.slice(i,i+20)};
    stmts.push(env.DNS_DB.prepare(
      "INSERT INTO dns_pending_reports(id,payload,created_at_ms,attempts) VALUES(?,?,?,0)"
    ).bind(jobKey ? jobKey+":"+i : crypto.randomUUID(),JSON.stringify(batch),Date.now()));
  }
  if(jobKey) stmts.push(env.DNS_DB.prepare("UPDATE monitor_probe_jobs SET state='done',finished_at=? WHERE id=?").bind(Date.now(),jobKey));
  if(stmts.length) await env.DNS_DB.batch(stmts);
}
async function flushReports(env){
  const started=Date.now();
  const lock=await env.DNS_DB.prepare("INSERT INTO dns_worker_meta(key,value) VALUES('probe_report_drain_lease',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(dns_worker_meta.value AS INTEGER)<?").bind(String(started+90000),started).run();
  if(!lock.meta?.changes)return {sent:0,failed:0,skipped:true};
  let sent=0,failed=0,applied=0,acknowledged=0,expired=0,coalesced=0;
  try{
    await env.DNS_DB.prepare("CREATE TABLE IF NOT EXISTS monitor_forward_ack(server_id TEXT PRIMARY KEY,checked_at_ms INTEGER NOT NULL,status TEXT NOT NULL,ack_at_ms INTEGER NOT NULL)").run();
    const {results:pending}=await env.DNS_DB.prepare("SELECT id,payload,created_at_ms FROM dns_pending_reports ORDER BY created_at_ms DESC,id LIMIT 180").all();
    const {results:eligible}=await env.DNS_DB.prepare("SELECT t.server_id,t.source_status,t.updated_at_ms,a.checked_at_ms AS acknowledged_at,a.status AS acknowledged_status FROM dns_targets t LEFT JOIN monitor_forward_ack a ON a.server_id=t.server_id WHERE t.active=1").all();
    const byId=new Map(eligible.map(t=>[t.server_id,t]));
    const inventoryFreshAt=Number(await readMeta(env,"last_inventory_success")||0);
    const latest=new Map(), decoded=[];
    for(const item of pending??[]){
      if(started-Number(item.created_at_ms)>210000){
        await env.DNS_DB.prepare("DELETE FROM dns_pending_reports WHERE id=?").bind(item.id).run();expired++;continue;
      }
      const checks=JSON.parse(item.payload).checks;decoded.push({id:item.id,checks});
      for(const check of checks){
        const at=Date.parse(check.checked_at);
        if(!Number.isFinite(at)||started-at>200000||!byId.has(check.server_id))continue;
        if(at>Number(latest.get(check.server_id)?.at||0))latest.set(check.server_id,{check,at});
      }
    }
    // Raw minute-by-minute DNS observations remain in dns_samples. The slower
    // authoritative bridge receives changes first and staggered stable refreshes.
    const ranked=[];
    for(const [id,row] of latest){
      const t=byId.get(id), previous=Number(t.acknowledged_at||0);
      // The signed inventory is checked every cycle; unchanged per-target rows are refreshed less often.
      if(started-inventoryFreshAt>90000||started-Number(t.updated_at_ms)>180000||row.at<=previous)continue;
      const source=t.source_status==="online"?"ok":t.source_status==="offline"?"down":t.source_status==="unstable"?"degraded":null;
      const changed=row.check.status!=="unknown"&&source!==null&&source!==row.check.status;
      const recovering=t.acknowledged_status==="down"&&row.check.status==="ok";
      const interval=row.check.status==="ok"?240000:120000;
      if(!changed&&!recovering&&started-previous<interval)continue;
      if(row.check.status==="unknown")continue;
      ranked.push({...row,priority:changed||recovering?0:row.check.status!=="ok"?1:2,previous});
    }
    ranked.sort((a,b)=>a.priority-b.priority||a.previous-b.previous||b.at-a.at);
    const selected=ranked.slice(0,100), chunks=[];
    for(let i=0;i<selected.length;i+=10)chunks.push(selected.slice(i,i+10));
    let cursor=0;
    const acknowledgedRows=new Map();
    await Promise.all(Array.from({length:Math.min(2,chunks.length)},async()=>{
      while(Date.now()-started<35000){
        const rows=chunks[cursor++];if(!rows)return;
        try{
          const result=await api(env,"/api/public/edge-dns/report","POST",{checks:rows.map(r=>r.check)});
          if(Number(result.failed||0)>0)throw Error("origin_partial_apply_failure");
          // The report endpoint deduplicates on server_id + checked_at.
          if(result.mode==="shadow")throw Error("origin_report_shadow");
          if(result.mode!=="pilot"&&result.mode!=="cloudflare")throw Error("origin_apply_unconfirmed");
          if(Number(result.applied||0)<rows.length&&Number(result.accepted||0)>0)throw Error("origin_partial_ack");
          const records=rows.map(r=>({id:r.check.server_id,at:r.at,status:r.check.status}));
          await env.DNS_DB.prepare("INSERT INTO monitor_forward_ack(server_id,checked_at_ms,status,ack_at_ms) SELECT json_extract(value,'$.id'),json_extract(value,'$.at'),json_extract(value,'$.status'),? FROM json_each(?) WHERE true ON CONFLICT(server_id) DO UPDATE SET checked_at_ms=excluded.checked_at_ms,status=excluded.status,ack_at_ms=excluded.ack_at_ms WHERE excluded.checked_at_ms>monitor_forward_ack.checked_at_ms").bind(Date.now(),JSON.stringify(records)).run();
          records.forEach(r=>acknowledgedRows.set(r.id,r.at));
          sent+=Number(result.accepted||0);applied+=Number(result.applied||0);acknowledged+=rows.length;
        }catch(e){failed++;console.warn("edge_dns_delivery_failed",String(e?.message||e).slice(0,100));}
      }
    }));
    // Delete only superseded raw reports (their samples are already in D1),
    // acknowledged observations, or intentionally throttled stable observations.
    const keep=[];
    for(const item of decoded){
      const rows=item.checks.filter(check=>{
        const t=byId.get(check.server_id),row=latest.get(check.server_id),at=Date.parse(check.checked_at);
        if(!t||!row||at!==row.at||at<=Number(t.acknowledged_at||0)||at<=Number(acknowledgedRows.get(check.server_id)||0))return false;
        return ranked.some(r=>r.check.server_id===check.server_id&&r.at===at);
      });
      if(!rows.length){keep.push(env.DNS_DB.prepare("DELETE FROM dns_pending_reports WHERE id=?").bind(item.id));coalesced+=item.checks.length;}
      else if(rows.length!==item.checks.length){keep.push(env.DNS_DB.prepare("UPDATE dns_pending_reports SET payload=? WHERE id=?").bind(JSON.stringify({checks:rows}),item.id));coalesced+=item.checks.length-rows.length;}
    }
    if(keep.length)await env.DNS_DB.batch(keep);
    return {sent,failed,applied,acknowledged,expired,coalesced,selected:selected.length,eligible:ranked.length};
  }finally{
    await env.DNS_DB.prepare("UPDATE dns_worker_meta SET value='0' WHERE key='probe_report_drain_lease' AND value=?").bind(String(started+90000)).run();
  }
}
async function runCycle(env){
  if(!env.DNS_DB||!(env.REGION_WORKER_SECRET||env.SIGNING_KEY_JWK))
    throw new Error("Missing D1 or DNS bridge secret");
  const {targets,refreshed,fetchError,inventorySource}=await inventory(env);
  if(!targets.length){await putMeta(env,"last_cycle",JSON.stringify({timestamp:new Date().toISOString(),selected:0,inventory:0,inventory_refreshed:true,inventory_source:"signed_origin",reported:0,delivery_errors:0}));return {processed:0,delivered:{sent:0,failed:0}};}
  const localOnly=!!fetchError;
  const selected=chooseTargets(targets);
  const results=await gather(selected);
  await keepResults(env,results,!localOnly);
  // Do not enqueue old results for delivery while the source is unavailable.
  if(localOnly) await env.DNS_DB.prepare(
    "DELETE FROM dns_pending_reports WHERE created_at_ms<?"
  ).bind(Date.now()-10*60_000).run();
  const delivered=localOnly?{sent:0,failed:0}:await flushReports(env);
  await putMeta(env,"last_cycle",JSON.stringify({timestamp:new Date().toISOString(),
    selected:results.length,healthy:results.filter(x=>x.status==="ok").length,
    degraded:results.filter(x=>x.status==="degraded").length,
    down:results.filter(x=>x.status==="down").length,
    unknown:results.filter(x=>x.status==="unknown").length,
    inventory:targets.length,inventory_refreshed:refreshed,inventory_source:inventorySource,
    local_only:localOnly,origin_error:fetchError,reported:delivered.sent,delivery_errors:delivered.failed}));
  if(Date.now()%1440000<60000)
    await env.DNS_DB.prepare("DELETE FROM dns_samples WHERE checked_at_ms < ?")
      .bind(Date.now()-5*86400000).run();
  return {processed:results.length,delivered};
}
const dnsWorker = {
  async scheduled(_event,env,ctx){
    ctx.waitUntil(runCycle(env)
      .then(v=>console.log("cloudflare_dns_cycle_ok",JSON.stringify(v)))
      .catch(e=>console.error("cloudflare_dns_cycle_failed",String(e?.message??e).slice(0,150))));
  },
  async fetch(request,env){
    const url=new URL(request.url);
    if(request.method==="GET"&&url.pathname==="/dns-health"){
      const last=await readMeta(env,"last_cycle").catch(()=>null);
      const count=await env.DNS_DB.prepare("SELECT COUNT(*) AS total FROM dns_targets WHERE active=1").first().catch(()=>({total:0}));
      return Response.json({service:"streammonitor-dns-core",cloudflare_dns_engine:true,
        configured:!!env.DNS_DB&&!!(env.REGION_WORKER_SECRET||env.SIGNING_KEY_JWK),targets:Number(count?.total||0),
        last_cycle:last?JSON.parse(last):null},{headers:{"cache-control":"no-store"}});
    }
    return new Response("Not Found",{status:404});
  },
};


/**
 * Cloudflare Queue is the durable orchestrator for Telegram incident retries.
 * No Telegram chat ID, bot token, user message or personal data is stored in
 * Queue or D1. The existing server resolves recipients and performs sending
 * until credentials and sender are safely migrated independently.
 */
const TELEGRAM_DISPATCH_PATH="/api/public/edge-telegram/dispatch";
async function deliverTelegramTick(env,job){
  const payload=JSON.stringify({action:job.action,id:job.id,ts:Date.now()});
  const signed=await signatureHeaders(env,payload);
  const res=await fetch(ORIGIN+TELEGRAM_DISPATCH_PATH,{
    method:"POST",headers:{"content-type":"application/json",...signed},
    body:payload,cache:"no-store",signal:AbortSignal.timeout(45000)
  });
  if(!res.ok)throw new Error("telegram_bridge_http_"+res.status);
  const result=await res.json();
  if(!result||result.ok!==true)throw new Error("telegram_bridge_invalid_result");
  return result;
}
const telegramQueueWorker={
  scheduled(_event,env,ctx){
    if(!env.TELEGRAM_DB||!env.TELEGRAM_DELIVERY_QUEUE){
      console.warn("telegram_queue_not_configured");
      return;
    }
    ctx.waitUntil((async()=>{
      const flag=await env.TELEGRAM_DB.prepare("SELECT value FROM service_meta WHERE key='dispatch_enabled'").first();
      if(flag?.value!=="true")return;
      await env.TELEGRAM_DELIVERY_QUEUE.send({
        action:"run",id:crypto.randomUUID(),ts:Date.now()
      });
      console.log("telegram_queue_tick_enqueued");
    })().catch(err=>console.error("telegram_queue_enqueue_failed",String(err?.message||err).slice(0,130))));
  },
  async queue(batch,env){
    for(const msg of batch.messages){
      const task=msg.body;
      try{
        if (task?.action === "monitor-priority") {
          if (env.MONITOR_GUARD_MODE !== "shadow" || !Array.isArray(task.targets) || task.targets.length > 5
            || !Number.isFinite(task.ts) || Date.now() - task.ts > 90_000) {
            msg.ack();
            continue;
          }
          // Re-read authorized inventory: a queued host is never trusted.
          const allowed = await getTargets(env);
          const ids = new Set(task.targets.map(t => t.server_id));
          await reportHttpTargets(env, allowed.filter(t => ids.has(t.server_id)), !!allowed.isCloudflareMirror);
          msg.ack();
          continue;
        }
        if(!task||!["health","run"].includes(task.action)
          ||typeof task.id!=="string"||!/^[-a-f0-9]{36}$/i.test(task.id))
          throw new Error("telegram_queue_invalid_task");
        const result=await deliverTelegramTick(env,task);
        if(task.action==="run"&&result.skipped){
          msg.retry({delaySeconds:20});
          continue;
        }
        const completed=Date.now();
        await env.TELEGRAM_DB.prepare(
          "INSERT OR REPLACE INTO delivery_cycles(id,kind,scheduled_at_ms,completed_at_ms,status,attempted,delivered,delivery_errors,last_error) VALUES (?,?,?,?,?,?,?,?,?)"
        ).bind(task.id,task.action,Number(task.ts)||completed,completed,"completed",
          (result.attempted?.dns_offline||0)+(result.attempted?.dns_recovered||0)+(result.attempted?.server||0)+(result.attempted?.outbox||0),
          result.delivered||0,result.deliveryErrors||0,null).run();
        console.log("telegram_queue_dispatch_ok",JSON.stringify({
          mode:result.provider||result.mode,
          action:task.action,deliveryErrors:result.deliveryErrors||0,
          delivered:result.delivered||0
        }));
        msg.ack();
      }catch(err){
        const code=String(err?.message||"unknown").slice(0,100);
        console.error("telegram_queue_dispatch_failed",code);
        msg.retry({delaySeconds:30});
      }
    }
  }
};


/** Incremental, anonymized monitoring history mirror.
 * Authenticated read from the existing application. D1 stores no user
 * identifiers or hostnames, and never becomes an auth/payment database.
 */
async function syncMonitoringRollups(env){
  if(!env.METRICS_DB)return;
  const last=await env.METRICS_DB.prepare(
    "SELECT value FROM monitoring_sync_meta WHERE key='last_success_ms'"
  ).first();
  if(Number(last?.value||0)>0&&Date.now()-Number(last.value)<30*60_000)return;
  const signature=await signatureHeaders(env,"metrics-rollups-v1");
  const res=await fetch(ORIGIN+"/api/public/edge-metrics/rollups",{
    headers:signature,cache:"no-store",signal:AbortSignal.timeout(18000)
  });
  if(!res.ok)throw new Error("metrics_origin_http_"+res.status);
  const data=await res.json();
  if(data?.ok!==true||!Array.isArray(data.rollups)||data.rollups.length>15)
    throw new Error("metrics_invalid_source");
  const stamp=new Date().toISOString(),ms=Date.now();
  const stmts=[];
  for(const x of data.rollups){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(x.day))throw new Error("metrics_invalid_day");
    for(const field of ["servers","checks","ups","downs","degraded"]){
      if(!Number.isInteger(x[field])||x[field]<0)throw new Error("metrics_invalid_count");
    }
    stmts.push(env.METRICS_DB.prepare(
      "INSERT INTO monitoring_daily_rollups(day,servers,checks,ups,downs,degraded,avg_latency_ms,uptime_pct,captured_at,origin) VALUES(?,?,?,?,?,?,?,?,?,'signed-origin-incremental') ON CONFLICT(day) DO UPDATE SET servers=excluded.servers,checks=excluded.checks,ups=excluded.ups,downs=excluded.downs,degraded=excluded.degraded,avg_latency_ms=excluded.avg_latency_ms,uptime_pct=excluded.uptime_pct,captured_at=excluded.captured_at,origin=excluded.origin"
    ).bind(x.day,x.servers,x.checks,x.ups,x.downs,x.degraded,
      x.avg_latency_ms??null,x.uptime_pct??null,stamp));
  }
  if(!stmts.length)return;
  stmts.push(env.METRICS_DB.prepare(
    "INSERT INTO monitoring_sync_meta(key,value) VALUES('last_success_ms',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
  ).bind(String(ms)));
  await env.METRICS_DB.batch(stmts);
  console.log("cloudflare_monitoring_rollups_synced",JSON.stringify({days:data.rollups.length}));
}
const metricsWorker={
  scheduled(_event,env,ctx){
    if(!env.METRICS_DB)return;
    ctx.waitUntil(syncMonitoringRollups(env).catch(e=>
      console.warn("cloudflare_monitoring_rollups_sync_failed",String(e?.message||e).slice(0,150))));
  }
};

/** Enroll only a SHA-256 digest from a private Cloudflare service binding.
 * Plaintext BACKUP_BRIDGE_TOKEN is never returned, logged or copied to this
 * regional Worker. A signed request authenticates enrollment to the app.
 */
async function enrollmentControl(env){
  if(!env.BACKUP_ENROLLMENT||!env.DNS_DB)return;
  const read=async(key)=>{
    const row=await env.DNS_DB.prepare("SELECT value FROM dns_worker_meta WHERE key=?").bind(key).first();
    return row?.value??null;
  };
  const write=async(key,value)=>{
    await env.DNS_DB.prepare(
      "INSERT INTO dns_worker_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
    ).bind(key,String(value)).run();
  };
  if(await read("backup_enroll_requested")==="true"){
    const identity=await env.BACKUP_ENROLLMENT.getSecretFingerprint();
    if(!identity?.valid||!identity.sha256){
      await write("backup_enroll_status",identity?.configured?"secret_invalid_format":"secret_missing");
      await write("backup_enroll_requested","false");
      console.warn("backup_enrollment_invalid_format");
      return;
    }
    const payload=JSON.stringify({
      sha256:identity.sha256,timestamp:Date.now(),nonce:crypto.randomUUID()
    });
    const response=await fetch(ORIGIN+"/api/public/edge-backup/enroll",{
      method:"POST",headers:{"content-type":"application/json",...await signatureHeaders(env,payload)},
      body:payload,signal:AbortSignal.timeout(13000),cache:"no-store"
    });
    if(!response.ok){
      await write("backup_enroll_status","origin_http_"+response.status);
      console.warn("backup_enrollment_http_failure",response.status);
      return;
    }
    const confirmation=await response.json();
    if(confirmation.ok!==true)throw new Error("backup_enrollment_rejected");
    await write("backup_enroll_status","enrolled");
    await write("backup_enroll_requested","false");
    // Access test is read-only, no file transfer or secret exposure.
    const manifest=await env.BACKUP_ENROLLMENT.testManifest();
    await write("backup_manifest_status",manifest.ok?"verified_"+manifest.count:String(manifest.reason||"failed").slice(0,90));
    console.log("backup_enrollment_complete",JSON.stringify({manifestVerified:manifest.ok,count:manifest.count||0}));
  }
  if(await read("backup_integrity_requested")==="true"){
    await write("backup_integrity_requested","false");
    try{
      const result=await env.BACKUP_ENROLLMENT.verifyCanaryAndArchiveRange();
      await write("backup_integrity_status",result.ok?"canary_sha256_ok_archive_range_ok":String(result.reason||"failed").slice(0,120));
      console.log("backup_integrity_verified",JSON.stringify({ok:result.ok,canarySha256Match:result.canarySha256Match===true,archiveRangeSupported:result.archiveRangeSupported===true}));
    }catch(e){
      await write("backup_integrity_status","verification_failed");
      console.warn("backup_integrity_test_failed",String(e?.name||"error"));
    }
  }
  if(await read("backup_canary_requested")==="true"){
    await write("backup_canary_requested","false");
    const result=await env.BACKUP_ENROLLMENT.canaryCopySmall();
    await write("backup_canary_status",result.ok?("copied_"+(result.bytes||0)):String(result.reason||"error").slice(0,110));
    console.log("backup_canary_checked",JSON.stringify({ok:result.ok,bytes:result.bytes||0}));
  }
}
/** Internal Cloudflare service-binding fallback for new private backup Cron
 * propagation. Both entrypoints share the same D1 compare-and-set lease.
 * This invokes no public backup endpoint and exposes no secret.
 */
async function backupBulkControl(env){
  if(!env.BACKUP_ENROLLMENT||!env.DNS_DB)return;
  const configured=await env.DNS_DB.prepare(
    "SELECT value FROM dns_worker_meta WHERE key='backup_bulk_copy_requested'"
  ).first();
  if(configured?.value!=="true")return;
  const outcome=await env.BACKUP_ENROLLMENT.copyBackupBatch();
  console.log("backup_bulk_service_batch",JSON.stringify({mode:outcome.mode,source:outcome.source||null}));
  if(outcome.mode==="complete_and_disabled"){
    await env.DNS_DB.prepare(
      "UPDATE dns_worker_meta SET value='false' WHERE key='backup_bulk_copy_requested'"
    ).run();
  }
}
/** Verify the completed archive against a local-computer SHA256 by an
 * independent Worker. No archive or token is exposed to this Worker.
 */
async function backupArchiveVerifyControl(env){
  if(!env.BACKUP_VERIFY||!env.DNS_DB)return;
  const flag=await env.DNS_DB.prepare(
    "SELECT value FROM dns_worker_meta WHERE key='backup_archive_verify_requested'"
  ).first();
  if(flag?.value!=="true")return;
  const result=await env.BACKUP_VERIFY.verifyArchive();
  if(result.reason==="archive_not_yet_copied")return;
  const state=result.matched?"verified_sha256":"verification_failed";
  await env.DNS_DB.prepare(
    "INSERT INTO dns_worker_meta(key,value) VALUES('backup_archive_verify_status',?) "+
    "ON CONFLICT(key) DO UPDATE SET value=excluded.value"
  ).bind(state).run();
  await env.DNS_DB.prepare(
    "UPDATE dns_worker_meta SET value='false' WHERE key='backup_archive_verify_requested'"
  ).run();
  console.log("backup_archive_verification_completed",JSON.stringify({sha256Matched:result.matched===true,bytes:result.bytes||null,reason:result.reason||null}));
}
async function backupRecentArchiveVerifyControl(env){
  if(!env.BACKUP_VERIFY_RPC||!env.DNS_DB)return;
  const requested=await env.DNS_DB.prepare(
    "SELECT value FROM dns_worker_meta WHERE key='backup_recent_archive_verify_requested'"
  ).first();
  if(requested?.value!=="true")return;
  let result;
  try {
    result=await env.BACKUP_VERIFY_RPC.verifyRecentArchive();
  } catch (error) {
    // Store only an error class. Never log archive metadata, keys or bytes.
    await env.DNS_DB.prepare(
      "INSERT INTO dns_worker_meta(key,value) VALUES('backup_recent_archive_verify_error',?) "+
      "ON CONFLICT(key) DO UPDATE SET value=excluded.value"
    ).bind(String(error?.name||"error").slice(0,70)).run();
    return;
  }
  if(result?.reason==="recent_archive_not_available")return;
  const status=result?.ok===true
    ?"r2_full_sha256_computed_source_comparison_pending"
    :"r2_archive_read_failed";
  await env.DNS_DB.batch([
    env.DNS_DB.prepare(
      "INSERT INTO dns_worker_meta(key,value) VALUES('backup_recent_archive_verify_status',?) "+
      "ON CONFLICT(key) DO UPDATE SET value=excluded.value"
    ).bind(status),
    env.DNS_DB.prepare(
      "INSERT INTO dns_worker_meta(key,value) VALUES('backup_recent_archive_verify_requested','false') "+
      "ON CONFLICT(key) DO UPDATE SET value='false'"
    )
  ]);
  console.log("backup_recent_archive_stream_finished",
    JSON.stringify({r2_read_ok:result?.ok===true,bytes:result?.bytes??null}));
}



const PING_API="https://api.globalping.io/v1/measurements";
const PING_PER_MINUTE=3;
const PING_HEADERS={"accept":"application/json","user-agent":"StreamMonitor-NetworkHealth/1.0"};
async function pingOne(env,host,at){
 let r={status:"unknown",avg:null,min:null,max:null,loss:null,total:null,received:null,country:null,city:null,error:null};
 try{
  const create=await fetch(PING_API,{method:"POST",headers:{...PING_HEADERS,"content-type":"application/json"},body:JSON.stringify({type:"ping",target:host,locations:[{country:"BR",limit:1}],measurementOptions:{protocol:"ICMP",packets:3},inProgressUpdates:false}),signal:AbortSignal.timeout(6000),redirect:"manual"});
  if(create.status===429){await putMeta(env,"icmp_ping_pause_until",String(Date.now()+3600000));throw Error("provider_rate_limited");}
  if(!create.ok)throw Error("provider_http_"+create.status);
  const m=await create.json();
  if(typeof m.id!=="string"||!/^[-a-zA-Z0-9]{6,100}$/.test(m.id)||Number(m.probesCount)!==1)throw Error("invalid_measurement");
  const deadline=Date.now()+22000;let etag=null;
  while(Date.now()<deadline){
   await new Promise(resolve=>setTimeout(resolve,1200));
   const res=await fetch(PING_API+"/"+encodeURIComponent(m.id),{headers:{...PING_HEADERS,...(etag?{"if-none-match":etag}:{})},signal:AbortSignal.timeout(5000),redirect:"manual"});
   if(res.status===304)continue;
   if(res.status===429){await putMeta(env,"icmp_ping_pause_until",String(Date.now()+3600000));throw Error("provider_rate_limited");}
   if(!res.ok)throw Error("result_http_"+res.status);
   etag=res.headers.get("etag");
   const data=await res.json();if(data.status==="in-progress")continue;
   const item=data.results?.[0],stats=item?.result?.stats;
   if(item?.result?.status!=="finished"||!stats||item?.probe?.country!=="BR"||!Number.isInteger(stats.total)||stats.total<1||stats.total>3||!Number.isInteger(stats.rcv)||stats.rcv<0||stats.rcv>stats.total)throw Error("inconclusive_measurement");
   const finite=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=120000?v:null;
   r.total=stats.total;r.received=stats.rcv;r.loss=100*(stats.total-stats.rcv)/stats.total;
   r.avg=finite(stats.avg);r.min=finite(stats.min);r.max=finite(stats.max);
   r.country="BR";r.city=typeof item.probe.city==="string"?item.probe.city.slice(0,80):null;
   r.status=stats.rcv===0?"no_reply":stats.rcv<stats.total?"packet_loss":"reachable";
   break;
  }
  if(r.status==="unknown")r.error="measurement_timeout";
 }catch(e){r.error=String(e?.message||"measurement_error").slice(0,80);}
 const checked=Date.now(),values=[r.status,r.avg,r.min,r.max,r.loss,r.total,r.received,r.country,r.city,r.error];
 await env.DNS_DB.batch([
  env.DNS_DB.prepare("INSERT INTO icmp_ping_samples(host,checked_at_ms,status,avg_rtt_ms,min_rtt_ms,max_rtt_ms,packet_loss_pct,packets_sent,packets_received,country,city,error_kind) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(host,checked,...values),
  env.DNS_DB.prepare("INSERT INTO icmp_ping_current(host,attempted_at_ms,checked_at_ms,status,avg_rtt_ms,min_rtt_ms,max_rtt_ms,packet_loss_pct,packets_sent,packets_received,country,city,error_kind) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(host) DO UPDATE SET attempted_at_ms=excluded.attempted_at_ms,checked_at_ms=excluded.checked_at_ms,status=excluded.status,avg_rtt_ms=excluded.avg_rtt_ms,min_rtt_ms=excluded.min_rtt_ms,max_rtt_ms=excluded.max_rtt_ms,packet_loss_pct=excluded.packet_loss_pct,packets_sent=excluded.packets_sent,packets_received=excluded.packets_received,country=excluded.country,city=excluded.city,error_kind=excluded.error_kind WHERE excluded.attempted_at_ms>=icmp_ping_current.attempted_at_ms").bind(host,at,checked,...values)
 ]);
 return r.status;
}
async function runIcmpRotation(env,targets,ts){
 const minute=Math.floor(ts/60000);
 if(Date.now()-ts>20000||Number(await readMeta(env,"icmp_ping_pause_until")||0)>Date.now())return;
 const claim=await env.DNS_DB.prepare("INSERT OR IGNORE INTO icmp_ping_runs(minute,started_at_ms) VALUES(?,?)").bind(minute,Date.now()).run();
 if(!claim.meta?.changes)return;
 // A fresh signed inventory is required; never send paths, credentials, private names or IP literals.
 const hosts=[...new Set(targets.map(t=>hostName(t.host)).filter(h=>h&&!/\.(local|internal|localhost|test|invalid|example|onion|lan|home|corp)$/.test(h)))];
 if(!hosts.length)return;
 const {results}=await env.DNS_DB.prepare("SELECT j.value AS host FROM json_each(?) j LEFT JOIN icmp_ping_current c ON c.host=j.value ORDER BY COALESCE(c.attempted_at_ms,0),j.value LIMIT ?").bind(JSON.stringify(hosts),PING_PER_MINUTE).all();
 const selected=results.map(r=>r.host);
 // Keep two slots in the fair rotation; at most one slot is reserved for a
 // recent incident, and never retest a priority hostname within 15 minutes.
 let priorityHost=null;
 if(selected.length>=3){
  try{
   const urgent=await env.DNS_DB.prepare("SELECT g.host,MAX(CASE WHEN e.diagnostic='http_failure_dns_resolves' THEN 3 WHEN e.dns_evidence='negative_confirmed' THEN 2 ELSE 1 END) urgency FROM monitor_evidence_v2 e JOIN dns_guard_v2_current g ON g.server_id=e.server_id LEFT JOIN icmp_ping_current p ON p.host=g.host WHERE (e.http_evidence='http_failure' OR e.dns_evidence IN ('negative_confirmed','negative_pending','partial','recovering')) AND COALESCE(p.attempted_at_ms,0)<? AND g.host IN (SELECT value FROM json_each(?)) GROUP BY g.host ORDER BY urgency DESC,MIN(COALESCE(p.attempted_at_ms,0)),g.host LIMIT 1").bind(ts-900000,JSON.stringify(hosts)).first();
   if(urgent?.host&&!selected.includes(urgent.host)){selected[2]=urgent.host;priorityHost=urgent.host;}
  }catch{/* Fair rotation is always available if evidence lookup fails. */}
 }
 await env.DNS_DB.prepare("UPDATE icmp_ping_runs SET selected=? WHERE minute=?").bind(selected.length,minute).run();
 // Reserve each attempt before external work; unknown results never change DNS/HTTP status.
 const outcomes=await Promise.allSettled(selected.map(host=>pingOne(env,host,Date.now())));
 const completed=outcomes.filter(x=>x.status==="fulfilled"&&x.value!=="unknown").length;
 await env.DNS_DB.prepare("UPDATE icmp_ping_runs SET completed=?,unknown=? WHERE minute=?").bind(completed,outcomes.length-completed,minute).run();
 if(minute%60===0)await env.DNS_DB.batch([
  env.DNS_DB.prepare("DELETE FROM icmp_ping_samples WHERE checked_at_ms<?").bind(ts-7*86400000),
  env.DNS_DB.prepare("DELETE FROM icmp_ping_runs WHERE started_at_ms<?").bind(ts-7*86400000)
 ]);
 await putMeta(env,"icmp_ping_last_cycle",JSON.stringify({timestamp:new Date().toISOString(),eligible_hosts:hosts.length,selected:selected.length,completed,unknown:outcomes.length-completed,priority_selected:priorityHost?1:0,mode:"diagnostic_only"}));
}

const PROBE_SHARD_SIZE=20;
async function enqueueProbeCycle(env) {
  const ts=Date.now(), minute=Math.floor(ts/60000);
  await env.DNS_DB.prepare("CREATE TABLE IF NOT EXISTS monitor_probe_jobs(id TEXT PRIMARY KEY,state TEXT NOT NULL,started_at INTEGER NOT NULL,finished_at INTEGER)").run();
  if(minute%15===0)await env.DNS_DB.prepare("DELETE FROM monitor_probe_jobs WHERE started_at<?").bind(ts-86400000).run();
  if(minute%24===0) {await env.DNS_DB.prepare("DELETE FROM dns_samples WHERE id IN (SELECT id FROM dns_samples WHERE checked_at_ms<? ORDER BY checked_at_ms LIMIT 15000)").bind(ts-5*86400000).run();await env.DNS_DB.prepare("DELETE FROM dns_evidence_v2 WHERE rowid IN (SELECT rowid FROM dns_evidence_v2 WHERE checked_at_ms<? LIMIT 15000)").bind(ts-2*86400000).run();}
  const sources=await Promise.allSettled([inventory(env),getTargets(env)]);
  let jobs=[], counts={dns:0,http:0};
  for(const [idx,kind] of [[0,"dns"],[1,"http"]]){
    if(sources[idx].status!=="fulfilled"){console.warn("probe_inventory_failed",kind);continue;}
    const targets=kind==="dns"?sources[idx].value.targets:sources[idx].value;
    if(kind==="http") {
      const mirror=await mirrorSignedTargets(env.DNS_DB,targets,targets.length).catch(()=>null);
      if(!mirror?.ok) console.warn("http_inventory_mirror_not_updated",mirror?.skipped||"error");
    }
    const ids=[...new Set(targets.map(t=>String(t.server_id)))].sort();
    counts[kind]=ids.length;
    for(let i=0;i<ids.length;i+=PROBE_SHARD_SIZE){
      jobs.push({body:{action:"probe-shard",kind,id:kind+":"+minute+":"+i,ts,ids:ids.slice(i,i+PROBE_SHARD_SIZE)}});
    }
  }
  for(let i=0;i<jobs.length;i+=100) await env.MONITOR_PROBE_QUEUE.sendBatch(jobs.slice(i,i+100));
  const previous=await readMeta(env,"probe_queue_last_dispatch");
  if(previous){
    const prev=JSON.parse(previous);
    const from=Number(prev.started_at_ms||Date.parse(prev.timestamp));
    if(Number.isFinite(from)&&from<ts){
      const observed=await env.DNS_DB.prepare("SELECT count(distinct server_id) AS selected,count(distinct CASE WHEN status='ok' THEN server_id END) AS healthy,count(distinct CASE WHEN status='degraded' THEN server_id END) AS degraded,count(distinct CASE WHEN status='down' THEN server_id END) AS down,count(distinct CASE WHEN status='unknown' THEN server_id END) AS unknown FROM dns_samples WHERE checked_at_ms>=? AND checked_at_ms<?").bind(from,ts).first();
      await putMeta(env,"last_cycle",JSON.stringify({timestamp:new Date(ts).toISOString(),...observed,inventory:prev.dns,inventory_refreshed:true,inventory_source:"signed_origin",mode:"parallel_queue",local_only:false}));
    }
  }
  await putMeta(env,"probe_queue_last_dispatch",JSON.stringify({timestamp:new Date().toISOString(),started_at_ms:ts,...counts,jobs:jobs.length}));
  console.log("probe_queue_dispatch",JSON.stringify(counts));
  if(sources[0].status==="fulfilled")await runIcmpRotation(env,sources[0].value.targets,ts).catch(e=>console.warn("icmp_rotation_failed",String(e?.message||e).slice(0,100)));
}
async function consumeProbeJobs(batch,env){
  for(const msg of batch.messages){
    const task=msg.body;
    if(task?.action!=="probe-shard"||!["dns","http"].includes(task.kind)||!Array.isArray(task.ids)||task.ids.length>PROBE_SHARD_SIZE||!Number.isFinite(task.ts)||typeof task.id!=="string"||Date.now()-task.ts>80000){msg.ack();continue;}
    let claimed=false;
    try {
      const ids=new Set(task.ids);
      let allowed;
      if(task.kind==="dns"){
        const r=await api(env,"/api/public/edge-dns/targets");
        if(!Array.isArray(r.targets)||r.count!==r.targets.length||r.targets.length>3000)throw Error("invalid_inventory");
        allowed=r.targets.filter(t=>ids.has(String(t.server_id))&&hostName(t.host)).map(t=>({...t,source_status:t.dns_status}));
      } else {
        allowed=(await getTargets(env)).filter(t=>ids.has(String(t.server_id)));
      }
      if(Date.now()-task.ts>80000||!allowed.length){msg.ack();continue;}
      const claim=await env.DNS_DB.prepare("INSERT OR IGNORE INTO monitor_probe_jobs(id,state,started_at) VALUES(?,'running',?)").bind(task.id,Date.now()).run();
      if(!claim.meta?.changes){msg.ack();continue;}
      claimed=true;
      if(task.kind==="dns"){
        const checks=await gather(allowed);
        await keepResults(env,checks,true,task.id);
      } else {
        // Do not replay an uncertain origin write. A fresh cycle supplies the next observation.
        await reportHttpTargets(env,allowed);
        await env.DNS_DB.prepare("UPDATE monitor_probe_jobs SET state='done',finished_at=? WHERE id=?").bind(Date.now(),task.id).run();
      }
      msg.ack();
    }catch(e){
      console.warn("probe_shard_failed",task.kind,String(e?.message||e).slice(0,120));
      if(claimed){
        await env.DNS_DB.prepare("UPDATE monitor_probe_jobs SET state='failed',finished_at=? WHERE id=? AND state='running'").bind(Date.now(),task.id).run().catch(()=>{});
        msg.ack();
      } else msg.retry({delaySeconds:5});
    }
  }
}

export default {
  scheduled(event,env,ctx){
    if(env.MONITOR_PROBE_QUEUE){
      ctx.waitUntil(enqueueProbeCycle(env).catch(e=>console.error("probe_queue_dispatch_failed",String(e?.message||e).slice(0,120))));
      ctx.waitUntil(flushReports(env).then(r=>putMeta(env,"probe_queue_last_drain",JSON.stringify({timestamp:new Date().toISOString(),...r}))).catch(e=>console.error("probe_report_drain_failed",String(e?.message||e).slice(0,120))));
    }else{
      regionalWorker.scheduled(event,env,ctx);
      dnsWorker.scheduled(event,env,ctx);
    }
    telegramQueueWorker.scheduled(event,env,ctx);
    metricsWorker.scheduled(event,env,ctx);
    if(env.BACKUP_ENROLLMENT)ctx.waitUntil(enrollmentControl(env).catch(e=>console.warn("backup_enroll_control_failed",String(e?.message||e).slice(0,130))));
    if(env.BACKUP_ENROLLMENT)ctx.waitUntil(backupBulkControl(env).catch(e=>console.error("backup_bulk_service_failed",String(e?.message||e).slice(0,130))));
    if(env.BACKUP_VERIFY)ctx.waitUntil(backupArchiveVerifyControl(env).catch(e=>console.error("backup_sha256_check_failed",String(e?.name||"error"))));
    if(env.BACKUP_VERIFY_RPC)ctx.waitUntil(backupRecentArchiveVerifyControl(env).catch(e=>console.error("backup_recent_sha256_check_failed",String(e?.name||"error"))));
  },
  queue(batch,env,ctx){
    return batch.queue==="streammonitor-monitor-probes"?consumeProbeJobs(batch,env):telegramQueueWorker.queue(batch,env,ctx);
  },
  fetch(request,env,ctx){
    const path=new URL(request.url).pathname;
    return path==="/dns-health"?dnsWorker.fetch(request,env,ctx):regionalWorker.fetch(request,env,ctx);
  }
};
