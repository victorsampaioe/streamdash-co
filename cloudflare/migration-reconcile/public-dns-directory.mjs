// Atomic permission-aware public directory snapshot. No private fields are stored.
export async function refreshPublicDnsDirectory(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("directory_not_configured");
 const flags=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(flags?.enabled!==0)throw Error("directory_gate_closed");
 const keyData=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(keyData.kty!=="EC"||keyData.crv!=="P-256"||keyData.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||keyData.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("directory_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",keyData,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const resource="public_dns_directory",path="/api/public/migration/shadow-metadata",ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",path,resource,"0"].join("\n")));
 const response=await fetchImpl("https://streammonitor.site"+path+"?resource="+resource+"&page=0",{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(12000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("")}});
 if(response.status>=300&&response.status<400)throw Error("directory_source_redirect_refused");
 if(!response.ok)throw Error("directory_source_http_"+response.status);
 const text=await response.text();if(text.length>200000)throw Error("directory_oversize");
 const d=JSON.parse(text);
 if(d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!==resource||d.page!==0||d.has_more!==false||!Number.isSafeInteger(d.source_time_ms)||Math.abs(Date.now()-d.source_time_ms)>30000||!Array.isArray(d.records)||d.records.length>1000||d.total_count!==d.records.length||d.records.some(r=>!r||Object.keys(r).sort().join(",")!=="current_status,last_checked_at,name"||typeof r.name!=="string"||!r.name||r.name.length>500||!["up","down","degraded","unknown"].includes(r.current_status)||(r.last_checked_at!==null&&typeof r.last_checked_at!=="string")))throw Error("directory_snapshot_invalid");
 await db.prepare("INSERT INTO migration_public_dns_directory(id,source_time_ms,rows_json) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,rows_json=excluded.rows_json WHERE excluded.source_time_ms>=migration_public_dns_directory.source_time_ms").bind(d.source_time_ms,JSON.stringify(d.records)).run();
}
