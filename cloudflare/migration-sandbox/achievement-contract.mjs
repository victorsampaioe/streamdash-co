const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const text=(v,max)=>typeof v==="string"&&v.length>0&&v.length<=max;
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function validateAchievementSnapshot(d,now=Date.now()){
 if(!d||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!=="achievement_snapshot"||d.page!==0||d.has_more!==false||d.total_count!==1||!Number.isSafeInteger(d.source_time_ms)||Math.abs(d.source_time_ms-now)>30000||!Array.isArray(d.records)||d.records.length!==1)throw Error("achievement_snapshot_invalid");
 const r=d.records[0];
 if(!exact(r,["catalog","unlocked"])||!Array.isArray(r.catalog)||r.catalog.length>100||!Array.isArray(r.unlocked)||r.unlocked.length>5000)throw Error("achievement_records_invalid");
 const codes=new Set(),ids=new Set();
 for(const c of r.catalog){if(!exact(c,["code","emoji","title","description"])||!text(c.code,100)||!text(c.emoji,32)||!text(c.title,200)||!text(c.description,2000)||codes.has(c.code))throw Error("achievement_catalog_invalid");codes.add(c.code)}
 for(const u of r.unlocked){if(!exact(u,["id","user_id","achievement_code","unlocked_at","server_id"])||!uuid(u.id)||ids.has(u.id)||!uuid(u.user_id)||!codes.has(u.achievement_code)||!text(u.unlocked_at,64)||!Number.isFinite(Date.parse(u.unlocked_at))||Date.parse(u.unlocked_at)>now+60000||(u.server_id!==null&&!uuid(u.server_id)))throw Error("achievement_unlock_invalid");ids.add(u.id)}
 return r;
}
