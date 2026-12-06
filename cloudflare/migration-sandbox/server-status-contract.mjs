const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const text=(v,n,nullable=false)=>(nullable&&v===null)||(typeof v==="string"&&v.length<=n);
const timestamp=v=>v===null||(text(v,64)&&Number.isFinite(Date.parse(v)));
const num=v=>v===null||(typeof v==="number"&&Number.isFinite(v)&&v>=0);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const status=v=>["up","down","degraded","unknown"].includes(v);
const sf=["id","name","description","current_status","last_latency_ms","last_checked_at","ssl_days_remaining","dns_status","last_dns_check_at","monitoring_paused","dns_enabled"];
const cf=["status","checked_at","latency_ms"];
const rf=["region_code","total","ups","downs","min_ms","max_ms","avg_ms","p95_ms"];
export function validateServerStatus(p){
 if(!exact(p,["server","checks","regions"])||!exact(p.server,sf)||JSON.stringify(p).length>80000)return false;
 const s=p.server;
 if(!uuid(s.id)||!text(s.name,500)||!text(s.description,2000,true)||!status(s.current_status)||!num(s.last_latency_ms)||!timestamp(s.last_checked_at)||!timestamp(s.last_dns_check_at)||!text(s.dns_status,40,true)||typeof s.monitoring_paused!=="boolean"||typeof s.dns_enabled!=="boolean"||!(s.ssl_days_remaining===null||Number.isSafeInteger(s.ssl_days_remaining)))return false;
 if(!Array.isArray(p.checks)||p.checks.length>60||p.checks.some(c=>!exact(c,cf)||!status(c.status)||c.checked_at===null||!timestamp(c.checked_at)||!num(c.latency_ms)))return false;
 if(!Array.isArray(p.regions)||p.regions.length>80||new Set(p.regions.map(r=>r?.region_code)).size!==p.regions.length)return false;
 return p.regions.every(r=>exact(r,rf)&&text(r.region_code,64)&&integer(r.total)&&integer(r.ups)&&integer(r.downs)&&r.ups+r.downs<=r.total&&["min_ms","max_ms","avg_ms","p95_ms"].every(k=>num(r[k])));
}
export function validateServerStatusExport(d,now=Date.now()){
 if(!d||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!=="public_server_status_snapshot"||d.page!==0||d.has_more!==false||!Number.isSafeInteger(d.source_time_ms)||Math.abs(d.source_time_ms-now)>30000||!Array.isArray(d.records)||d.records.length>40||d.total_count!==d.records.length)throw Error("server_status_export_invalid");
 const seen=new Set();
 for(const r of d.records){if(!exact(r,["snapshot_key","payload"])||typeof r.snapshot_key!=="string"||!/^server-status:[a-z0-9-]{1,64}$/.test(r.snapshot_key)||seen.has(r.snapshot_key)||!validateServerStatus(r.payload))throw Error("server_status_record_invalid");seen.add(r.snapshot_key)}
 return d.records;
}
