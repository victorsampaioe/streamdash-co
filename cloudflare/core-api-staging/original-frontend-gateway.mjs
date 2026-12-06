import {nativeMcpActivity} from "./mcp-activity-read.mjs";
import {nativePageSettings} from "./page-settings-read.mjs";
import {nativeAuditLab} from "./audit-lab.mjs";
import {nativePublicServerStatus} from "./public-server-status.mjs";
import {nativeHelpSettings} from "./help-settings-read.mjs";
import {nativeAchievements} from "./achievements-read.mjs";
import {nativeLanding} from "./public-landing.mjs";
import {nativeRadarAdmin} from "../radar-bloqueios/native-admin.mjs";
import {nativeRaffleRead} from "../sorteios/native-read.mjs";
import {radarBrasilRead} from "./radar-brasil.mjs";
import {handleNativeVitrine} from "../vitrine-ai/native.mjs";
// Same-origin gateway for the original application's Cloudflare migration.
// Deploy only on the staging hostname, using the existing private CORE service.
// No production DNS, no public worker.dev endpoint, no arbitrary proxying.
const API = new Map([
  ["/cf-api/auth/me", ["GET", "/auth/me"]],
  ["/cf-api/auth/csrf", ["GET", "/auth/csrf"]],
  ["/cf-api/auth/request", ["POST", "/auth/request"]],
  ["/cf-api/auth/password", ["POST", "/auth/password"]],
  ["/cf-api/auth/logout", ["POST", "/auth/logout"]],
  ["/cf-api/v1/account", ["GET", "/v1/account"]],
  ["/cf-api/v1/account/access", ["GET", "/v1/account/access"]],
  ["/cf-api/v1/account/finance", ["GET", "/v1/account/finance"]],
  ["/cf-api/v1/profile", ["GET", "/v1/profile"]],
  ["/cf-api/v1/servers", ["GET", "/v1/servers"]],
  ["/cf-api/v1/subscriptions", ["GET", "/v1/subscriptions"]],
  ["/cf-api/v1/payments", ["GET", "/v1/payments"]],
  ["/cf-api/v1/admin/summary", ["GET", "/v1/admin/summary"]],
]);
const PRIVATE = {"Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer", "X-Robots-Tag":"noindex, nofollow", "X-Content-Type-Options":"nosniff"};
const fail=(status)=>Response.json({error:"unavailable"},{status,headers:PRIVATE});
// Read only, session identity verified by the private core; never select Telegram targets.
async function alertChannels(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json();
 const id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const db=env.MIGRATION_DB;
 if(!db)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_alert_channels' AND status='metadata_synced' AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const result=await db.prepare("SELECT channel_id,name,enabled FROM migration_alert_channels_stage a WHERE owner_id=? AND kind='telegram' AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='alert_channels' AND t.source_id=a.channel_id) ORDER BY channel_id LIMIT 201").bind(id).all();
 if(!result.success||!Array.isArray(result.results)||result.results.length>200)return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",synced_at:sync.last_checked_at,channels:result.results.map(({channel_id,name,enabled})=>({channel_id,name,enabled}))},{headers:PRIVATE});
}

// Administrative read model: authorize through the private core before D1 access.
async function telegramOutbox(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json();
 if(!s?.user?.id||!Array.isArray(s.roles)||!s.roles.includes("admin"))return fail(403);
 const db=env.MIGRATION_DB;
 if(!db)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_telegram_outbox' AND status='metadata_synced' AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const active=" WHERE NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='telegram_outbox' AND t.source_id=o.outbox_id)";
 const [counts,recent]=await db.batch([db.prepare("SELECT status,count(*) total FROM migration_telegram_outbox_stage o"+active+" GROUP BY status ORDER BY status"),db.prepare("SELECT outbox_id,status,source,attempts,created_at,delivered_at FROM migration_telegram_outbox_stage o"+active+" ORDER BY created_at DESC LIMIT 100")]);
 if(!counts.success||!recent.success||!Array.isArray(counts.results)||!Array.isArray(recent.results))return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",synced_at:sync.last_checked_at,counts:counts.results.map(({status,total})=>({status,total})),recent:recent.results.map(({outbox_id,status,source,attempts,created_at,delivered_at})=>({outbox_id,status,source,attempts,created_at,delivered_at}))},{headers:PRIVATE});
}

// Real regional measurements, not synthetic pilot rows. Current ownership is resolved in
// the fresh private account mirror; the caller cannot choose a tenant or arbitrary server.
async function dnsHistory(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const db=env.MIGRATION_DB,edge=env.DNS_DB;
 if(!db||!edge)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_servers' AND status='metadata_synced' AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const list=await db.prepare("SELECT server_id,name,host FROM migration_servers_stage s WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id) ORDER BY server_id LIMIT 201").bind(id).all();
 if(!list.success||!Array.isArray(list.results)||list.results.length>200)return fail(503);
 const now=Date.now(),since=now-7*86400000,rows=[];
 // Match the current host as well as ID; never disclose hosts, resolver details or raw payloads.
 // Do not attribute samples predating the target's last recorded change to the current host.
 for(let i=0;i<list.results.length;i+=20){
   const batch=list.results.slice(i,i+20);
   const results=await edge.batch(batch.map(x=>edge.prepare("SELECT count(*) total,coalesce(sum(CASE WHEN d.status='down' THEN 1 ELSE 0 END),0) downs,coalesce(sum(CASE WHEN d.status='ok' THEN 1 ELSE 0 END),0) ups,max(d.checked_at_ms) latest_ms,min(d.checked_at_ms) earliest_ms FROM dns_samples d JOIN dns_targets t ON t.server_id=d.server_id WHERE d.server_id=? AND t.host=? AND t.active=1 AND d.checked_at_ms>=? AND d.checked_at_ms<=? AND d.checked_at_ms>=t.updated_at_ms").bind(x.server_id,x.host,since,now)));
   if(results.length!==batch.length||results.some(r=>!r.success||r.results?.length!==1))return fail(503);
   for(let j=0;j<batch.length;j++){const x=batch[j],r=results[j].results[0];rows.push({server_id:x.server_id,name:x.name,total:r.total,downs:r.downs,ups:r.ups,latest_ms:r.latest_ms,earliest_ms:r.earliest_ms});}
 }
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",synced_at:sync.last_checked_at,period_days:7,rows},{headers:PRIVATE});
}

// Current DNS measurements from the production monitoring database, not the origin's status.
async function currentMonitoring(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const db=env.MIGRATION_DB,edge=env.DNS_DB;
 if(!db||!edge)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_servers' AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const admin=Array.isArray(s.roles)&&s.roles.includes("admin");
 const active="NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id)";
 const query=db.prepare("SELECT server_id,name,host,monitoring_paused FROM migration_servers_stage s WHERE "+(admin?"":"owner_id=? AND ")+active+" ORDER BY server_id LIMIT 1001");
 const list=await (admin?query:query.bind(id)).all();
 if(!list.success||!Array.isArray(list.results)||list.results.length>1000)return fail(503);
 const now=Date.now(),rows=[];
 for(let i=0;i<list.results.length;i+=50){
  const batch=list.results.slice(i,i+50);
  const result=await edge.prepare("SELECT c.server_id,c.checked_at_ms,c.status,c.avg_response_ms FROM dns_current c JOIN dns_targets t ON t.server_id=c.server_id JOIN json_each(?) j ON c.server_id=json_extract(j.value,'$.server_id') AND t.host=json_extract(j.value,'$.host') WHERE t.active=1 AND c.checked_at_ms>=t.updated_at_ms AND c.checked_at_ms<=?").bind(JSON.stringify(batch.map(({server_id,host})=>({server_id,host}))),now).all();
  if(!result.success||!Array.isArray(result.results))return fail(503);
  const map=new Map(result.results.map(r=>[r.server_id,r]));
  for(const x of batch){
   const r=map.get(x.server_id),paused=x.monitoring_paused===1;
   const fresh=r&&Number.isSafeInteger(r.checked_at_ms)&&r.checked_at_ms>0&&now-r.checked_at_ms<=15*60000;
   const status=paused?"paused":!r?"unknown":!fresh?"stale":r.status==="ok"?"ok":r.status==="down"?"down":"unknown";
   rows.push({server_id:x.server_id,name:x.name,status,checked_at_ms:r?.checked_at_ms??null,latency_ms:fresh&&!paused&&Number.isFinite(r.avg_response_ms)&&r.avg_response_ms>=0?r.avg_response_ms:null});
  }
 }
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",scope:admin?"admin":"owner",synced_at:sync.last_checked_at,rows},{headers:PRIVATE});
}

// Aggregate administrative measurements, deliberately excludes settings, secrets and raw payloads.
async function adminMonitor(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json();
 if(!s?.user?.id||!Array.isArray(s.roles)||!s.roles.includes("admin"))return fail(403);
 const db=env.MIGRATION_DB,edge=env.DNS_DB;
 if(!db||!edge)return fail(503);
 const now=Date.now(),since=now-15*60000;
 const [audit,dns]=await Promise.all([
 db.prepare("SELECT module,status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module LIKE 'auto_shadow_%' ORDER BY module LIMIT 100").all(),
 edge.batch([
 edge.prepare("SELECT status,count(*) total,max(checked_at_ms) latest_ms FROM dns_current WHERE checked_at_ms BETWEEN ? AND ? GROUP BY status").bind(since,now),
 edge.prepare("SELECT region_code,status,count(*) total,max(checked_at_ms) latest_ms FROM edge_http_samples WHERE checked_at_ms BETWEEN ? AND ? GROUP BY region_code,status ORDER BY region_code,status").bind(since,now),
 edge.prepare("SELECT count(*) total FROM dns_targets WHERE active=1")
 ])]);
 if(!audit.success||!Array.isArray(audit.results)||dns.length!==3||dns.some(r=>!r.success||!Array.isArray(r.results)))return fail(503);
 const modules=audit.results.map(({module,status,source_count,edge_count,last_checked_at})=>{
 const age=now-Date.parse(last_checked_at.replace(" ","T")+"Z");
 return {module,status,source_count,edge_count,last_checked_at,verified:status==="metadata_synced"&&Number.isSafeInteger(source_count)&&source_count===edge_count&&Number.isFinite(age)&&age>=-60000&&age<=1800000};
 });
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",as_of_ms:now,window_minutes:15,modules,dns:dns[0].results.map(({status,total,latest_ms})=>({status,total,latest_ms})),http:dns[1].results.map(({region_code,status,total,latest_ms})=>({region_code,status,total,latest_ms})),active_targets:dns[2].results[0]?.total??null},{headers:PRIVATE});
}

// Read-only activation catalog and session-owned order metadata. No payment or fulfillment.
async function activationRead(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const admin=url.pathname==="/cf-api/v1/admin/activation-catalog";
 if(admin&&(!Array.isArray(s.roles)||!s.roles.includes("admin")))return fail(403);
 const db=env.ACTIVATION_DB;if(!db)return fail(503);
 const catalog=await db.prepare("SELECT app_id,name,module,sale_price_cents,is_active,updated_at_ms FROM app_catalog "+(admin?"":"WHERE is_active=1 ")+"ORDER BY name,app_id LIMIT 1001").all();
 if(!catalog.success||!Array.isArray(catalog.results)||catalog.results.length>1000)return fail(503);
 const items=catalog.results.map(({app_id,name,module,sale_price_cents,is_active,updated_at_ms})=>({app_id,name,module,sale_price_cents,is_active,updated_at_ms}));
 if(admin)return Response.json({ok:true,mode:"STAGING_READ_ONLY",items},{headers:PRIVATE});
 const order=await db.prepare("SELECT request_id,app_name,sale_price_cents,status,created_at_ms,updated_at_ms FROM activation_requests WHERE owner_user_id=? ORDER BY created_at_ms DESC LIMIT 100").bind(id).all();
 if(!order.success||!Array.isArray(order.results))return fail(503);
 const orders=order.results.map(({request_id,app_name,sale_price_cents,status,created_at_ms,updated_at_ms})=>({request_id,app_name,sale_price_cents,status,created_at_ms,updated_at_ms}));
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",items,orders},{headers:PRIVATE});
}

// Only production-order metadata. No payment payload, code ciphertext or delivery.
async function tvplusRead(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const db=env.TVPLUS_DB;if(!db)return fail(503);
 const result=await db.prepare("SELECT order_id,status,amount_cents,period_index,created_at_ms,updated_at_ms FROM tvplus_orders WHERE owner_user_id=? AND asaas_environment='production' ORDER BY created_at_ms DESC LIMIT 100").bind(id).all();
 if(!result.success||!Array.isArray(result.results))return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",items:result.results.map(({order_id,status,amount_cents,period_index,created_at_ms,updated_at_ms})=>({order_id,status,amount_cents,period_index,created_at_ms,updated_at_ms}))},{headers:PRIVATE});
}

// Tenant-scoped DNS status, preserving the existing intelligence assessment.
// Source evidence and raw provider data are never projected to this reseller route.
async function radarRead(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const headers={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const access=await env.CORE.fetch(new Request(new URL("/v1/account/access",url.origin),{headers}));
 if(!access.ok)return fail(access.status===401?401:503);
 const a=await access.json();
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||a.authoritative!==false)return fail(503);
 if(!["admin","reseller_credits","subscription_active"].includes(a.state))return fail(403);
 const db=env.MIGRATION_DB,dns=env.DNS_DB;if(!db||!dns)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_servers' AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const source=await db.prepare("SELECT server_id,name,host,monitoring_paused FROM migration_servers_stage s WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id) ORDER BY server_id LIMIT 401").bind(id).all();
 if(!source.success||!Array.isArray(source.results)||source.results.length>400)return fail(503);
 const states=new Map(),now=Date.now();
 for(let i=0;i<source.results.length;i+=50){
 const ids=source.results.slice(i,i+50).map(x=>x.server_id);
 const r=await dns.prepare("SELECT server_id,owner_id,host,status,confidence,first_identified_ms,last_checked_ms FROM radar_states WHERE owner_id=? AND server_id IN (SELECT value FROM json_each(?))").bind(id,JSON.stringify(ids)).all();
 if(!r.success||!Array.isArray(r.results))return fail(503);
 for(const x of r.results)if(x.owner_id===id)states.set(x.server_id,x);
 }
 const labels={unknown:"Ainda não há evidências suficientes.",normal:"A última análise não identificou sinais suficientes de bloqueio.",possible:"A análise identificou sinais que precisam de confirmação.",confirmed:"A última análise registrou bloqueio confirmado.",risk:"A análise registrou um sinal de risco.",normalized:"A última análise registrou normalização."};
 const iso=v=>Number.isSafeInteger(v)&&v>0&&v<=now?new Date(v).toISOString():null;
 const servers=source.results.map(x=>{
 const r=states.get(x.server_id);
 const fresh=!!r&&r.host===x.host&&x.monitoring_paused!==1&&Number.isSafeInteger(r.last_checked_ms)&&r.last_checked_ms<=now&&r.last_checked_ms>=now-1200000&&Object.hasOwn(labels,r.status)&&["low","medium","high"].includes(r.confidence);
 const status=fresh?r.status:"unknown";
 return {id:x.server_id,name:x.name||"Servidor",host:x.host,status,confidence:fresh?r.confidence:"low",identifiedAt:fresh?iso(r.first_identified_ms):null,lastCheckedAt:fresh?iso(r.last_checked_ms):null,regions:[],technicalSummary:fresh?labels[status]:"Sem análise recente atribuível ao alvo atual.",history:[]};
 });
 const lastUpdatedAt=servers.map(s=>s.lastCheckedAt).filter(Boolean).sort().at(-1)||null;
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",verifiedOwnership:true,lastUpdatedAt,servers},{headers:PRIVATE});
}


// Public directory: only the explicitly published snapshot; never read private server rows.
// Fail closed on stale or incomplete permission snapshots.
async function publicDnsDirectory(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 if(!env.MIGRATION_DB)return fail(503);
 const row=await env.MIGRATION_DB.prepare("SELECT rows_json,source_time_ms FROM migration_public_dns_directory WHERE id=1 AND source_time_ms BETWEEN ? AND ?").bind(Date.now()-90000,Date.now()+5000).first();
 if(!row||typeof row.rows_json!=="string"||row.rows_json.length>200000)return fail(503);
 const rows=JSON.parse(row.rows_json);
 if(!Array.isArray(rows)||rows.length>1000||rows.some(r=>!r||typeof r.name!=="string"||r.name.length>500||!["up","down","degraded","unknown"].includes(r.current_status)||(r.last_checked_at!==null&&typeof r.last_checked_at!=="string")))return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",rows:rows.map(({name,current_status,last_checked_at})=>({name,current_status,last_checked_at}))},{headers:PRIVATE});
}

// Published-only snapshots (fed by migration-reconcile). Slug comes from the path only; stale or absent = fail closed.
const SNAPSHOT_MAX_AGE_MS=10*60_000;
async function readSnapshot(env,key){
 if(!env.MIGRATION_DB)return null;
 const row=await env.MIGRATION_DB.prepare("SELECT payload_json FROM migration_public_snapshots WHERE snapshot_key=? AND source_time_ms BETWEEN ? AND ?").bind(key,Date.now()-SNAPSHOT_MAX_AGE_MS,Date.now()+5000).first();
 if(!row||typeof row.payload_json!=="string"||row.payload_json.length>200000)return null;
 return JSON.parse(row.payload_json);
}
async function publicReseller(request,env,url,slug,kind){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 if(!env.MIGRATION_DB)return fail(503);
 const rows=await env.MIGRATION_DB.batch([
  env.MIGRATION_DB.prepare("SELECT source_time_ms FROM migration_public_snapshots WHERE snapshot_key='reseller_manifest'"),
  env.MIGRATION_DB.prepare("SELECT payload_json,source_time_ms FROM migration_public_snapshots WHERE snapshot_key=?").bind(kind+":"+slug)
 ]);
 if(rows.some(r=>!r.success))return fail(503);
 const manifest=rows[0].results?.[0],row=rows[1].results?.[0],now=Date.now();
 if(!manifest||!Number.isSafeInteger(manifest.source_time_ms)||manifest.source_time_ms<now-SNAPSHOT_MAX_AGE_MS||manifest.source_time_ms>now+5000)return fail(503);
 if(!row)return fail(404);
 if(row.source_time_ms!==manifest.source_time_ms||typeof row.payload_json!=="string"||row.payload_json.length>80000)return fail(503);
 const page=JSON.parse(row.payload_json);
 if(!page||typeof page!=="object"||Array.isArray(page)||typeof page.name!=="string"||!Array.isArray(page.servers)||page.servers.length>80)return fail(503);
 // Defense in depth: only whitelisted public fields reach the browser.
 const fields=kind==="status"?["name","description","checked_at"]:["name","tagline","intro","logo_url","primary_color","accent_color","whatsapp"];
 const serverFields=kind==="status"?["id","name","description","current_status","dns_status","dns_enabled","last_checked_at","last_dns_check_at","monitoring_paused","last_latency_ms"]:["id","name","status","checked_at","dns_label"];
 const project=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
 if(page.servers.some(s=>!s||typeof s!=="object"||typeof s.id!=="string"||typeof s.name!=="string"))return fail(503);
 const safe={...project(page,fields),servers:page.servers.map(s=>project(s,serverFields))};
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",page:safe},{headers:PRIVATE});
}
async function rankingRead(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const snap=await readSnapshot(env,"ranking");
 if(!snap||!Array.isArray(snap.iptv)||!Array.isArray(snap.stability))return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",iptv:snap.iptv.slice(0,100),stability:snap.stability.slice(0,10)},{headers:PRIVATE});
}

const vitrinePath=(pathname)=>{
 if(/^\/cf-api\/v1\/vitrine\/video-lab(?:\/(?:create|toggle|remove|file\/[0-9a-f-]{36}))?$/.test(pathname))return pathname.replace("/cf-api/v1/vitrine","/native");
 const exact={"/cf-api/v1/vitrine/identity":"/native/identity","/cf-api/v1/vitrine/generations":"/native/generations","/cf-api/v1/vitrine/quota":"/native/quota","/cf-api/v1/vitrine/brand":"/native/brand","/cf-api/v1/vitrine/brand/logo":"/native/brand/logo","/cf-api/v1/vitrine/ai/generate":"/native/generate","/cf-api/v1/vitrine/catalog":"/native/catalog","/cf-api/v1/vitrine/catalog/detail":"/native/catalog/detail"};
 if(Object.hasOwn(exact,pathname))return exact[pathname];
 const generation=/^\/cf-api\/v1\/vitrine\/generations\/([0-9a-f-]{36})\/file$/.exec(pathname);
 if(generation)return "/native/generations/"+generation[1]+"/file";
 const logo=/^\/cf-api\/v1\/vitrine\/brand-logo\/([a-f0-9]{64})$/.exec(pathname);
 if(logo)return "/native/brand-logo/"+logo[1];
 return null;
};

export default {
 async fetch(request, env) {
   const url=new URL(request.url);
   if(url.protocol!=="https:" || url.hostname!=="staging.streammonitor.site" || request.headers.has("authorization"))return fail(404);
   const nativeVitrine=vitrinePath(url.pathname);
   if(nativeVitrine){
    try{
     const logoVersion=nativeVitrine.startsWith("/native/brand-logo/")&&/^v=\d+$/.test(url.search.slice(1));
     if(!env.VITRINE||(url.search&&!logoVersion))return fail(url.search?400:503);
     if(request.method==="POST"&&(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site"))return fail(403);
     const upstream=new URL(nativeVitrine,url.origin);
     const forwarded=new Request(upstream,request);
     // TMDB stays in the existing gateway secret binding. No secret is copied
     // to the browser, or to the separate staging generation Worker.
     const isCatalog=nativeVitrine==="/native/catalog"||nativeVitrine==="/native/catalog/detail";
     const response=isCatalog
       ?await handleNativeVitrine(forwarded,env,upstream)
       :await env.VITRINE.fetch(forwarded);
     const headers=new Headers(response.headers);for(const [k,v] of Object.entries(PRIVATE))if(!headers.has("cache-control")||!nativeVitrine.includes("brand-logo"))headers.set(k,v);
     return new Response(response.body,{status:response.status,headers});
    }catch{return fail(503);}
   }
   if(["/cf-api/v1/admin/audit-lab","/cf-api/v1/admin/audit-lab/run"].includes(url.pathname)){try{return await nativeAuditLab(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/admin/radar-bloqueios")return nativeRadarAdmin(request,env,url);
   const raffle=/^\/cf-api\/v1\/raffles\/(access|drafts|open|history)$/.exec(url.pathname);
   if(raffle){try{return await nativeRaffleRead(request,env,url,raffle[1]);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/mcp/activity"){try{return await nativeMcpActivity(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/page/settings"){try{return await nativePageSettings(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/help/settings"){try{return await nativeHelpSettings(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/achievements"){try{return await nativeAchievements(request,env,url);}catch{return fail(503);}}
   const serverStatus=/^\/cf-api\/v1\/public\/server-status\/([a-z0-9-]{1,64})$/.exec(url.pathname);
   if(serverStatus){try{return await nativePublicServerStatus(request,env,url,serverStatus[1]);}catch{return fail(503);}}
   const landing=/^\/cf-api\/v1\/public\/landing\/([a-z0-9-]{1,64})$/.exec(url.pathname);
   if(landing){try{return await nativeLanding(request,env,url,landing[1]);}catch{return fail(503);}}
   const pubReseller=/^\/cf-api\/v1\/public\/reseller\/([a-z0-9-]{1,64})\/(status|help)$/.exec(url.pathname);
   if(pubReseller){try{return await publicReseller(request,env,url,pubReseller[1],pubReseller[2]);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/ranking"){try{return await rankingRead(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/public/dns-directory"){try{return await publicDnsDirectory(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/alert-channels"){try{return await alertChannels(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/admin/telegram-outbox"){try{return await telegramOutbox(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/dns-history"){try{return await dnsHistory(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/monitoring-current"){try{return await currentMonitoring(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/admin/monitoring"){try{return await adminMonitor(request,env,url);}catch{return fail(503);}}
   if(["/cf-api/v1/activation-catalog","/cf-api/v1/admin/activation-catalog"].includes(url.pathname)){try{return await activationRead(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/tvplus/orders"){try{return await tvplusRead(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/radar/brasil"){try{return await radarBrasilRead(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/radar/mine"){try{return await radarRead(request,env,url);}catch{return fail(503);}}
   const route=API.get(url.pathname);
   const confirmation=url.pathname==="/auth/consume" && ["GET","POST"].includes(request.method);
   const welcome=url.pathname==="/auth/welcome" && request.method==="GET";
   if(!route&&!confirmation&&!welcome)return fail(404);
   if(route&&request.method!==route[0])return fail(405);
   if(request.method==="POST" && (url.search || request.headers.get("sec-fetch-site")==="cross-site"))return fail(403);
   if(route&&url.pathname!=="/cf-api/v1/servers"&&url.search)return fail(400);
   try {
     const upstream=new URL(route?route[1]:url.pathname,url.origin);
     upstream.search=url.search;
     const response=await env.CORE.fetch(new Request(upstream,request));
     const headers=new Headers(response.headers);
     for(const [k,v] of Object.entries(PRIVATE))headers.set(k,v);
     if(welcome){return new Response(null,{status:303,headers:{...PRIVATE,Location:response.status===200?"/app":"/auth"}});}
     const loc=headers.get("location");
     if(loc){
       const dest=new URL(loc,url.origin);
       if(dest.origin!==url.origin||!["/auth/welcome","/auth/login","/dashboard"].includes(dest.pathname))return fail(502);
       headers.set("location",dest.pathname==="/dashboard"?"/app":dest.pathname==="/auth/login"?"/auth":"/auth/welcome");
     }
     return new Response(response.body,{status:response.status,headers});
   }catch{return fail(503);}
 }
};
