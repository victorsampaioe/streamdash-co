import {validatePageSettingsExport} from "./page-settings-contract.mjs";
const RESOURCE="page_settings_snapshot",PATH="/api/public/migration/shadow-metadata";
export async function refreshPageSettings(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("page_settings_snapshot_unconfigured");
 if((await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first())?.enabled!==0)throw Error("page_settings_snapshot_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("page_settings_snapshot_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",PATH,RESOURCE,"0"].join("\n")));
 const response=await fetchImpl("https://streammonitor.site"+PATH+"?resource="+RESOURCE+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(25000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(v=>v.toString(16).padStart(2,"0")).join("")}});
 if(!response.ok)throw Error("page_settings_snapshot_http_"+response.status);


 const raw=await response.text();if(raw.length>1600000)throw Error("page_settings_export_oversize");
 const d=JSON.parse(raw),rows=validatePageSettingsExport(d),at=d.source_time_ms;
 const guard="NOT EXISTS(SELECT 1 FROM migration_page_settings_manifest WHERE id=1 AND source_time_ms>=?)";
 // Keep unchanged snapshots intact. The timestamp guard is checked in the same atomic batch.
 const owners=JSON.stringify(rows.map(r=>r.owner_id));
 const incremental=new TextEncoder().encode(owners).length<=90000;
 const statements=[incremental
  ? db.prepare("DELETE FROM migration_page_settings_private WHERE "+guard+" AND owner_id NOT IN (SELECT value FROM json_each(?))").bind(at,owners)
  : db.prepare("DELETE FROM migration_page_settings_private WHERE "+guard).bind(at)];
 for(let i=0;i<rows.length;i+=5){
  const chunk=JSON.stringify(rows.slice(i,i+5));if(new TextEncoder().encode(chunk).length>90000)throw Error("page_settings_chunk_oversize");
  statements.push(db.prepare("INSERT INTO migration_page_settings_private(owner_id,payload_json) SELECT json_extract(value,'$.owner_id'),json_extract(value,'$.payload_json') FROM json_each(?) WHERE "+guard+" ON CONFLICT(owner_id) DO UPDATE SET payload_json=excluded.payload_json WHERE migration_page_settings_private.payload_json IS NOT excluded.payload_json").bind(chunk,at));
 }
 statements.push(db.prepare("INSERT INTO migration_page_settings_manifest(id,source_time_ms,owner_count) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,owner_count=excluded.owner_count WHERE excluded.source_time_ms>migration_page_settings_manifest.source_time_ms").bind(at,rows.length));
 const result=await db.batch(statements);if(!result.every(x=>x.success===true))throw Error("page_settings_sync_failed");
 return {owners:rows.length};
}