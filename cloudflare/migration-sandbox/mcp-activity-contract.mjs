const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const fields=["id","user_id","tool","outcome","created_at"];
export function validateMcpActivity(d,now=Date.now()){
 if(!d||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!=="mcp_activity_snapshot"||d.page!==0||d.has_more!==false||!Number.isSafeInteger(d.source_time_ms)||Math.abs(d.source_time_ms-now)>30000||!Array.isArray(d.records)||d.records.length>1000||d.total_count!==d.records.length)throw Error("mcp_activity_snapshot_invalid");
 const seen=new Set();
 for(const r of d.records){
 if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).length!==fields.length||!fields.every(k=>Object.hasOwn(r,k))||!uuid(r.id)||!uuid(r.user_id)||seen.has(r.id)||typeof r.tool!=="string"||!/^[-a-zA-Z0-9_.]{1,100}$/.test(r.tool)||!["ok","error"].includes(r.outcome)||typeof r.created_at!=="string"||r.created_at.length>64||!Number.isFinite(Date.parse(r.created_at))||Date.parse(r.created_at)>now+60000)throw Error("mcp_activity_row_invalid");
 seen.add(r.id);
 }
 return d.records;
}
