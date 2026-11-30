const SLUG=/^[a-zA-Z0-9_-]{1,100}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const text=(v,n)=>typeof v==="string"&&v.length<=n;
const state=v=>["up","down","degraded","unknown","pending","testing"].includes(v);
const optNum=v=>v===null||Number.isSafeInteger(v);
const optDate=v=>v===null||text(v,64)&&Number.isFinite(Date.parse(v));
const bool=v=>typeof v==="boolean";
export function sanitizePublicStatus(entry){
 const s=entry?.server;
 if(!SLUG.test(entry?.slug||"")||!s||!UUID.test(s.id||"")||!text(s.name,200)||!(s.description===null||text(s.description,2000))||!state(s.current_status)||!optNum(s.last_latency_ms)||!optDate(s.last_checked_at)||!optNum(s.ssl_days_remaining)||!(s.dns_status===null||text(s.dns_status,32))||!optDate(s.last_dns_check_at)||!bool(s.monitoring_paused)||!bool(s.dns_enabled)||!Array.isArray(entry.checks)||entry.checks.length>60)throw Error("public_status_invalid");
 const checks=entry.checks.map(c=>{
  if(!state(c?.status)||!c.checked_at||!optDate(c.checked_at)||!optNum(c.latency_ms))throw Error("public_check_invalid");
  return {status:c.status,checked_at:c.checked_at,latency_ms:c.latency_ms};
 });
 const {id,name,description,current_status,last_latency_ms,last_checked_at,ssl_days_remaining,dns_status,last_dns_check_at,monitoring_paused,dns_enabled}=s;
 return {slug:entry.slug,server:{id,name,description,current_status,last_latency_ms,last_checked_at,ssl_days_remaining,dns_status,last_dns_check_at,monitoring_paused,dns_enabled},checks};
}
export async function refreshPublicServerStatus(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("public_status_unconfigured");
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();if(gate?.enabled!==0)throw Error("public_status_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("signer_invalid");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const rows=[],seen=new Set(),start=Date.now();let total=null,complete=false;
 for(let page=0;page<100;page++){
  const path="/api/public/migration/shadow-metadata",resource="public_server_status",ts=String(Date.now());
  if(Date.now()-start>55000)throw Error("snapshot_timeout");
  const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",path,resource,String(page)].join("\n")));
  const r=await fetchImpl("https://streammonitor.site"+path+"?resource="+resource+"&page="+page,{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("")}});
  if(!r.ok||!r.headers.get("content-type")?.startsWith("application/json"))throw Error("source_unavailable");
  const raw=await r.text();if(raw.length>125000)throw Error("source_oversize");
  const d=JSON.parse(raw);
  if(d.ok!==true||d.schema_version!==1||d.mode!=="SHADOW_ONLY"||d.resource!==resource||d.page!==page||!Number.isSafeInteger(d.source_time_ms)||Math.abs(Date.now()-d.source_time_ms)>30000||!Number.isSafeInteger(d.total_count)||d.total_count<0||d.total_count>1000||!Array.isArray(d.records)||d.records.length>10||typeof d.has_more!=="boolean")throw Error("source_invalid");
  if(total!==null&&total!==d.total_count)throw Error("source_changed");total=d.total_count;
  for(const x of d.records){const v=sanitizePublicStatus(x);if(seen.has(v.slug))throw Error("duplicate_slug");seen.add(v.slug);rows.push(v);}
  if(!d.has_more){complete=true;break;}if(d.records.length!==10)throw Error("incomplete_page");
 }
 if(!complete||rows.length!==total)throw Error("incomplete_snapshot");
 const raw=JSON.stringify(rows);if(raw.length>1750000)throw Error("snapshot_oversize");
 const r=await db.prepare("INSERT INTO migration_public_server_status(id,source_time_ms,rows_json) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,rows_json=excluded.rows_json WHERE excluded.source_time_ms>=migration_public_server_status.source_time_ms").bind(start,raw).run();if(!r.success)throw Error("snapshot_write_failed");
 return rows.length;
}
export async function readPublicServerStatus(db,slug,now=Date.now()){
 if(!SLUG.test(slug||""))return {status:404};
 if(!db)return {status:503};
 const row=await db.prepare("SELECT source_time_ms,rows_json FROM migration_public_server_status WHERE id=1 AND source_time_ms BETWEEN ? AND ?").bind(now-90000,now+5000).first();
 if(!row||!Number.isSafeInteger(row.source_time_ms)||row.source_time_ms<now-90000||row.source_time_ms>now+5000||!text(row.rows_json,1750000))return {status:503};
 const rows=JSON.parse(row.rows_json);if(!Array.isArray(rows)||rows.length>1000)throw Error("snapshot_invalid");
 const matches=rows.filter(x=>x?.slug===slug);
 if(matches.length===0)return {status:404};if(matches.length!==1)throw Error("duplicate_slug");
 const entry=sanitizePublicStatus(matches[0]);
 return {status:200,server:entry.server,checks:entry.checks};
}
