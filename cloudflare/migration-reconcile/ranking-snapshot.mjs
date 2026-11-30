const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const id=v=>typeof v==="string"&&UUID.test(v);
const str=v=>typeof v==="string"&&v.length<=250;
const num=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const optNum=v=>v===null||num(v);
const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
function project(v,fields){if(!v||typeof v!=="object")throw Error("ranking_invalid");const out={};for(const [k,check] of Object.entries(fields)){if(!check(v[k]))throw Error("ranking_invalid");out[k]=v[k];}return out}
export function validateRanking(data){
 if(!Array.isArray(data?.iptv)||data.iptv.length>100||!Array.isArray(data?.stability)||data.stability.length>10)throw Error("ranking_invalid");
 const common={server_id:id,owner_id:id,name:str};
 const iptv=data.iptv.map(r=>project(r,{...common,masked_id:id,health_score:v=>num(v)&&v<=100,channels:optNum,movies:optNum,series:optNum,categories:optNum,latency_ms:optNum,api_ms:optNum,synced_at:date}));
 const stability=data.stability.map(r=>project(r,{...common,masked_name:v=>typeof v==="string"&&/^Servidor [A-F0-9]{5}$/.test(v),avg_latency_ms:optNum,max_latency_ms:num,down_count:num,total_checks:v=>Number.isSafeInteger(v)&&v>=3,instability_score:num}));
 if(new Set(iptv.map(r=>r.server_id)).size!==iptv.length||new Set(stability.map(r=>r.server_id)).size!==stability.length||stability.some(r=>r.down_count>r.total_checks))throw Error("ranking_invalid");
 return {iptv,stability};
}
export function projectRanking(snapshot,owner,now=Date.now()){
 if(!id(owner))throw Error("ranking_owner_invalid");
 const {iptv,stability}=validateRanking(snapshot);
 return {iptv:iptv.filter(r=>Date.parse(r.synced_at)>now-172800000&&Date.parse(r.synced_at)<=now+5000).map(({owner_id,server_id,masked_id,...r})=>({...r,server_id:owner_id===owner?server_id:masked_id,is_mine:owner_id===owner})),stability:stability.map(({owner_id,server_id,name,masked_name,...r})=>({...r,name:owner_id===owner?name:masked_name}))};
}
export async function refreshRanking(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("ranking_unconfigured");
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)throw Error("ranking_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("ranking_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const resource="ranking_snapshot",path="/api/public/migration/shadow-metadata",ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",path,resource,"0"].join("\n")));
 const res=await fetchImpl("https://streammonitor.site"+path+"?resource="+resource+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("")}});
 if(!res.ok||!res.headers.get("content-type")?.startsWith("application/json"))throw Error("ranking_source_unavailable");
 const raw=await res.text();if(raw.length>125000)throw Error("ranking_oversize");const data=JSON.parse(raw);
 if(data.ok!==true||data.schema_version!==1||data.mode!=="SHADOW_ONLY"||data.resource!==resource||data.page!==0||data.has_more!==false||data.total_count!==1||data.records?.length!==1||!Number.isSafeInteger(data.source_time_ms)||Math.abs(Date.now()-data.source_time_ms)>30000)throw Error("ranking_snapshot_invalid");
 const snapshot=validateRanking(data.records[0]);
 await db.prepare("INSERT INTO migration_ranking_snapshot(id,source_time_ms,iptv_json,stability_json) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,iptv_json=excluded.iptv_json,stability_json=excluded.stability_json WHERE excluded.source_time_ms>=migration_ranking_snapshot.source_time_ms").bind(data.source_time_ms,JSON.stringify(snapshot.iptv),JSON.stringify(snapshot.stability)).run();
}
export async function readRanking(db,owner,now=Date.now()){
 if(!db)throw Error("ranking_unconfigured");
 const row=await db.prepare("SELECT source_time_ms,iptv_json,stability_json FROM migration_ranking_snapshot WHERE id=1").first();
 if(!row||!Number.isSafeInteger(row.source_time_ms)||row.source_time_ms<now-90000||row.source_time_ms>now+5000)throw Error("ranking_stale");
 return projectRanking({iptv:JSON.parse(row.iptv_json),stability:JSON.parse(row.stability_json)},owner,now);
}
