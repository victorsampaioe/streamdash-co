const RESOURCE="public_server_status_snapshot",PATH="/api/public/migration/shadow-metadata",MANIFEST="server_status_manifest";
import {validateServerStatusExport} from "./server-status-contract.mjs";
export async function refreshPublicServerStatus(env,fetchImpl=fetch){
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
 const raw=await response.text();if(raw.length>1100000)throw Error("public_snapshot_oversize");
 const d=JSON.parse(raw),records=validateServerStatusExport(d),at=d.source_time_ms;
 // A D1 batch is atomic. The manifest prevents an older run from restoring a
 // page that a newer completed snapshot removed. Ranking is not touched.
 const statements=records.map(r=>db.prepare("INSERT INTO migration_public_snapshots(snapshot_key,source_time_ms,payload_json) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM migration_public_snapshots WHERE snapshot_key=? AND source_time_ms>=?) ON CONFLICT(snapshot_key) DO UPDATE SET source_time_ms=excluded.source_time_ms,payload_json=excluded.payload_json WHERE excluded.source_time_ms>migration_public_snapshots.source_time_ms").bind(r.snapshot_key,at,JSON.stringify(r.payload),MANIFEST,at));
 statements.push(db.prepare("DELETE FROM migration_public_snapshots WHERE snapshot_key LIKE 'server-status:%' AND source_time_ms<? AND NOT EXISTS(SELECT 1 FROM migration_public_snapshots WHERE snapshot_key=? AND source_time_ms>=?)").bind(at,MANIFEST,at));
 statements.push(db.prepare("INSERT INTO migration_public_snapshots(snapshot_key,source_time_ms,payload_json) VALUES(?,?,?) ON CONFLICT(snapshot_key) DO UPDATE SET source_time_ms=excluded.source_time_ms,payload_json=excluded.payload_json WHERE excluded.source_time_ms>migration_public_snapshots.source_time_ms").bind(MANIFEST,at,JSON.stringify({count:records.length})));
 const result=await db.batch(statements);
 if(!result.every(r=>r.success===true))throw Error("public_snapshot_write_failed");
 return {count:records.length,source_time_ms:at};
}
