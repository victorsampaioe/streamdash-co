import {validateMcpActivity} from "./mcp-activity-contract.mjs";
const RESOURCE="mcp_activity_snapshot",PATH="/api/public/migration/shadow-metadata";
export async function refreshMcpActivity(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("mcp_activity_snapshot_unconfigured");
 if((await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first())?.enabled!==0)throw Error("mcp_activity_snapshot_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("mcp_activity_snapshot_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",PATH,RESOURCE,"0"].join("\n")));
 const response=await fetchImpl("https://streammonitor.site"+PATH+"?resource="+RESOURCE+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(25000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(v=>v.toString(16).padStart(2,"0")).join("")}});
 if(!response.ok)throw Error("mcp_activity_snapshot_http_"+response.status);


 const raw=await response.text();if(raw.length>500000)throw Error("mcp_activity_oversize");
 const d=JSON.parse(raw),rows=validateMcpActivity(d),at=d.source_time_ms;
 const guard="NOT EXISTS(SELECT 1 FROM migration_mcp_activity_manifest WHERE id=1 AND source_time_ms>=?)";
 const statements=[db.prepare("DELETE FROM migration_mcp_activity_stage WHERE "+guard).bind(at)];
 for(let i=0;i<rows.length;i+=50){
  const chunk=JSON.stringify(rows.slice(i,i+50));
  statements.push(db.prepare("INSERT INTO migration_mcp_activity_stage(id,user_id,tool,outcome,created_at) SELECT json_extract(value,'$.id'),json_extract(value,'$.user_id'),json_extract(value,'$.tool'),json_extract(value,'$.outcome'),json_extract(value,'$.created_at') FROM json_each(?) WHERE "+guard).bind(chunk,at));
 }
 statements.push(db.prepare("INSERT INTO migration_mcp_activity_manifest(id,source_time_ms,record_count) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,record_count=excluded.record_count WHERE excluded.source_time_ms>migration_mcp_activity_manifest.source_time_ms").bind(at,rows.length));
 const result=await db.batch(statements);if(result.length!==statements.length||result.some(x=>x.success!==true))throw Error("mcp_activity_sync_failed");
 return {records:rows.length};
}
