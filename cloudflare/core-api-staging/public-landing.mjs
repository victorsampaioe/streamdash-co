import {validateLanding} from "../migration-sandbox/landing-contract.mjs";
const HEADERS={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const error=status=>Response.json({error:"unavailable"},{status,headers:HEADERS});
export async function nativeLanding(request,env,url,slug){
 if(request.method!=="GET")return error(405);
 if(url.search)return error(400);
 if(!/^[a-z0-9-]{1,64}$/.test(slug)||!env.MIGRATION_DB)return error(503);
 const db=env.MIGRATION_DB;
 const rows=await db.batch([db.prepare("SELECT source_time_ms FROM migration_public_snapshots WHERE snapshot_key='landing_manifest'"),db.prepare("SELECT source_time_ms,payload_json FROM migration_public_snapshots WHERE snapshot_key=?").bind("landing:"+slug)]);
 if(rows.length!==2||rows.some(r=>r.success!==true))return error(503);
 const m=rows[0].results?.[0],r=rows[1].results?.[0],now=Date.now();
 if(!m||!Number.isSafeInteger(m.source_time_ms)||m.source_time_ms<now-10*60000||m.source_time_ms>now+5000)return error(503);
 if(!r)return error(404);
 if(r.source_time_ms!==m.source_time_ms||typeof r.payload_json!=="string"||r.payload_json.length>80000)return error(503);
 const p=JSON.parse(r.payload_json);
 if(!validateLanding(p,slug))return error(503);
 // Old checks are not proof of current availability. Never invent good metrics.
 const servers=p.servers.map(s=>{const t=Date.parse(s.last_checked_at||"");return Number.isFinite(t)&&t<=now&&now-t<=15*60000?s:{...s,status:"unknown",health:null,latency_ms:null}});
 const news=p.news.filter(n=>{const t=Date.parse(n.detected_at);return t<=now&&now-t<=7*86400000});
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",data:{page:p.page,servers,news}},{headers:HEADERS});
}
