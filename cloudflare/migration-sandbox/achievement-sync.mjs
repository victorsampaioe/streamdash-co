import {validateAchievementSnapshot} from "./achievement-contract.mjs";
const RESOURCE="achievement_snapshot",PATH="/api/public/migration/shadow-metadata";
export async function refreshAchievementSnapshot(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("achievement_snapshot_unconfigured");
 if((await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first())?.enabled!==0)throw Error("achievement_snapshot_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("achievement_snapshot_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",PATH,RESOURCE,"0"].join("\n")));
 const response=await fetchImpl("https://streammonitor.site"+PATH+"?resource="+RESOURCE+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(25000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(v=>v.toString(16).padStart(2,"0")).join("")}});
 if(!response.ok)throw Error("achievement_snapshot_http_"+response.status);

 const raw=await response.text();if(raw.length>1600000)throw Error("achievement_export_oversize");
 const d=JSON.parse(raw),r=validateAchievementSnapshot(d),at=d.source_time_ms;
 // D1 batch is transactional; the timestamp guard protects against out-of-order refreshes.
 const guard="NOT EXISTS(SELECT 1 FROM migration_achievement_manifest WHERE id=1 AND source_time_ms>=?)";
 const statements=[db.prepare("DELETE FROM migration_achievement_unlocked WHERE "+guard).bind(at),db.prepare("DELETE FROM migration_achievement_catalog WHERE "+guard).bind(at)];
 for(const [table,rows,columns] of [["migration_achievement_catalog",r.catalog,["code","emoji","title","description"]],["migration_achievement_unlocked",r.unlocked,["id","user_id","achievement_code","unlocked_at","server_id"]]]){
  for(let i=0;i<rows.length;i+=50){
   const chunk=JSON.stringify(rows.slice(i,i+50));if(new TextEncoder().encode(chunk).length>90000)throw Error("achievement_chunk_oversize");
   const fields=columns.map(c=>"json_extract(value,'$."+c+"')").join(",");
   statements.push(db.prepare("INSERT INTO "+table+"("+columns.join(",")+") SELECT "+fields+" FROM json_each(?) WHERE "+guard).bind(chunk,at));
  }
 }
 statements.push(db.prepare("INSERT INTO migration_achievement_manifest(id,source_time_ms,catalog_count,unlocked_count) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,catalog_count=excluded.catalog_count,unlocked_count=excluded.unlocked_count WHERE excluded.source_time_ms>migration_achievement_manifest.source_time_ms").bind(at,r.catalog.length,r.unlocked.length));
 const result=await db.batch(statements);
 if(!result.every(x=>x.success===true))throw Error("achievement_sync_failed");
 return {catalog:r.catalog.length,unlocked:r.unlocked.length};
}
