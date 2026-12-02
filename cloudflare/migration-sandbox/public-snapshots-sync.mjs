// Signed source bridge. Staging only; no production writes.
const RESOURCE="public_reseller_snapshots",PATH="/api/public/migration/shadow-metadata",MANIFEST="reseller_manifest";
const SLUG=/^(status|help):[a-z0-9-]{1,64}$/;
const STATUS_FIELDS=["name","description","checked_at","servers"];
const HELP_FIELDS=["name","tagline","intro","logo_url","primary_color","accent_color","whatsapp","servers"];
const STATUS_SERVER=["id","name","description","current_status","dns_status","dns_enabled","last_checked_at","last_dns_check_at","monitoring_paused","last_latency_ms"];
const HELP_SERVER=["id","name","status","checked_at","dns_label"];
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).every(k=>keys.includes(k));
export function validatePublicSnapshots(d,now=Date.now()){
 if(!obj(d)||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!==RESOURCE||d.page!==0||d.has_more!==false||!Number.isSafeInteger(d.source_time_ms)||Math.abs(now-d.source_time_ms)>30000||!Array.isArray(d.records)||d.records.length>80||d.total_count!==d.records.length)throw Error("public_snapshot_invalid");
 const keys=new Set();
 for(const r of d.records){
  if(!exact(r,["snapshot_key","payload"])||typeof r.snapshot_key!=="string"||!SLUG.test(r.snapshot_key)||keys.has(r.snapshot_key))throw Error("public_snapshot_key_invalid");
  keys.add(r.snapshot_key);
  const status=r.snapshot_key.startsWith("status:");
  const p=r.payload;
  if(!exact(p,status?STATUS_FIELDS:HELP_FIELDS)||typeof p.name!=="string"||!Array.isArray(p.servers)||p.servers.length>80||JSON.stringify(p).length>80000)throw Error("public_snapshot_payload_invalid");
  if(Object.entries(p).some(([k,v])=>k!=="servers"&&v!==null&&typeof v!=="string"))throw Error("public_snapshot_field_invalid");
  for(const s of p.servers){
   if(!exact(s,status?STATUS_SERVER:HELP_SERVER)||typeof s.id!=="string"||typeof s.name!=="string")throw Error("public_snapshot_server_invalid");
   for(const [k,v] of Object.entries(s)){
    if(k==="dns_enabled"||k==="monitoring_paused"){if(typeof v!=="boolean")throw Error("public_snapshot_boolean_invalid");}
    else if(k==="last_latency_ms"){if(v!==null&&(typeof v!=="number"||!Number.isFinite(v)))throw Error("public_snapshot_number_invalid");}
    else if(v!==null&&typeof v!=="string")throw Error("public_snapshot_string_invalid");
   }
  }
 }
 return d.records;
}
export async function refreshPublicResellerSnapshots(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("public_snapshot_unconfigured");
 if((await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first())?.enabled!==0)throw Error("public_snapshot_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("public_snapshot_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",PATH,RESOURCE,"0"].join("\n")));
 const response=await fetchImpl("https://streammonitor.site"+PATH+"?resource="+RESOURCE+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(25000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(v=>v.toString(16).padStart(2,"0")).join("")}});
 if(!response.ok)throw Error("public_snapshot_http_"+response.status);
 const raw=await response.text();if(raw.length>600000)throw Error("public_snapshot_oversize");
 const d=JSON.parse(raw),records=validatePublicSnapshots(d),at=d.source_time_ms;
 // A D1 batch is atomic. The manifest prevents an older run from restoring a
 // page that a newer completed snapshot removed. Ranking is not touched.
 const statements=records.map(r=>db.prepare("INSERT INTO migration_public_snapshots(snapshot_key,source_time_ms,payload_json) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM migration_public_snapshots WHERE snapshot_key=? AND source_time_ms>=?) ON CONFLICT(snapshot_key) DO UPDATE SET source_time_ms=excluded.source_time_ms,payload_json=excluded.payload_json WHERE excluded.source_time_ms>migration_public_snapshots.source_time_ms").bind(r.snapshot_key,at,JSON.stringify(r.payload),MANIFEST,at));
 statements.push(db.prepare("DELETE FROM migration_public_snapshots WHERE (snapshot_key LIKE 'status:%' OR snapshot_key LIKE 'help:%') AND source_time_ms<? AND NOT EXISTS(SELECT 1 FROM migration_public_snapshots WHERE snapshot_key=? AND source_time_ms>=?)").bind(at,MANIFEST,at));
 statements.push(db.prepare("INSERT INTO migration_public_snapshots(snapshot_key,source_time_ms,payload_json) VALUES(?,?,?) ON CONFLICT(snapshot_key) DO UPDATE SET source_time_ms=excluded.source_time_ms,payload_json=excluded.payload_json WHERE excluded.source_time_ms>migration_public_snapshots.source_time_ms").bind(MANIFEST,at,JSON.stringify({count:records.length})));
 const result=await db.batch(statements);
 if(!result.every(r=>r.success===true))throw Error("public_snapshot_write_failed");
 return {count:records.length,source_time_ms:at};
}
