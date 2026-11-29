const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const id=v=>typeof v==="string"&&UUID.test(v);
const text=v=>typeof v==="string"&&v.length<=2000;
const codes=["yearly_subscriber","no_incidents_30d","monitoring_100d","low_latency","ssl_always_valid"];
function validGrant(g){
 return g&&id(g.user_id)&&codes.includes(g.achievement_code)&&(g.achievement_code==="yearly_subscriber"?g.server_id===null:id(g.server_id));
}
function projectGrant(g){return {user_id:g.user_id,achievement_code:g.achievement_code,server_id:g.server_id};}
export function validateAchievements(d){
 if(!Array.isArray(d?.catalog)||d.catalog.length!==5||!Array.isArray(d?.unlocked)||d.unlocked.length>5000||!Array.isArray(d?.eligible)||d.eligible.length>3000)throw Error("achievement_invalid");
 const catalog=d.catalog.map(c=>{
  if(!c||!codes.includes(c.code)||![c.emoji,c.title,c.description].every(text))throw Error("achievement_invalid");
  return {code:c.code,emoji:c.emoji,title:c.title,description:c.description};
 });
 if(new Set(catalog.map(c=>c.code)).size!==5)throw Error("achievement_invalid");
 const unlocked=d.unlocked.map(g=>{
  if(!validGrant(g)||typeof g.unlocked_at!=="string"||!Number.isFinite(Date.parse(g.unlocked_at)))throw Error("achievement_invalid");
  return {...projectGrant(g),unlocked_at:g.unlocked_at};
 });
 const eligible=d.eligible.map(g=>{if(!validGrant(g))throw Error("achievement_invalid");return projectGrant(g)});
 return {catalog,unlocked,eligible};
}
export async function refreshAchievements(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("achievement_unconfigured");
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)throw Error("achievement_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("achievement_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const resource="achievement_snapshot",path="/api/public/migration/shadow-metadata",ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",path,resource,"0"].join("\n")));
 const res=await fetchImpl("https://streammonitor.site"+path+"?resource="+resource+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("")}});
 if(!res.ok||!res.headers.get("content-type")?.startsWith("application/json"))throw Error("achievement_source_unavailable");
 const raw=await res.text();if(raw.length>750000)throw Error("achievement_oversize");const d=JSON.parse(raw);
 if(d.ok!==true||d.schema_version!==1||d.mode!=="SHADOW_ONLY"||d.resource!==resource||d.page!==0||d.has_more!==false||d.total_count!==1||d.records?.length!==1||!Number.isSafeInteger(d.source_time_ms)||Math.abs(Date.now()-d.source_time_ms)>30000)throw Error("achievement_snapshot_invalid");
 const data=validateAchievements(d.records[0]);
 await db.prepare("INSERT INTO migration_achievement_snapshot(id,source_time_ms,snapshot_json) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,snapshot_json=excluded.snapshot_json WHERE excluded.source_time_ms>=migration_achievement_snapshot.source_time_ms").bind(d.source_time_ms,JSON.stringify(data)).run();
}
export async function readAchievements(db,owner,now=Date.now()){
 if(!db||!id(owner))throw Error("achievement_unconfigured");
 const row=await db.prepare("SELECT source_time_ms,snapshot_json FROM migration_achievement_snapshot WHERE id=1").first();
 if(!row||!Number.isSafeInteger(row.source_time_ms)||row.source_time_ms<now-90000||row.source_time_ms>now+5000)throw Error("achievement_stale");
 const d=validateAchievements(JSON.parse(row.snapshot_json));
 const existing=d.unlocked.filter(g=>g.user_id===owner);
 const seen=new Set(existing.map(g=>g.achievement_code+":"+(g.server_id??"")));
 return {catalog:d.catalog,unlocked:existing.map(({achievement_code,server_id,unlocked_at})=>({achievement_code,server_id,unlocked_at})),eligibleCount:new Set(d.eligible.filter(g=>g.user_id===owner&&!seen.has(g.achievement_code+":"+(g.server_id??""))).map(g=>g.achievement_code+":"+(g.server_id??""))).size};
}
