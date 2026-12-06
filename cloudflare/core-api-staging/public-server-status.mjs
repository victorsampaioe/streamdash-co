import {validateServerStatus} from "../migration-sandbox/server-status-contract.mjs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=status=>Response.json({error:"unavailable"},{status,headers});
export async function nativePublicServerStatus(request,env,url,slug){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 if(!env.MIGRATION_DB||!/^[a-z0-9-]{1,64}$/.test(slug))return fail(503);
 const db=env.MIGRATION_DB;
 const rows=await db.batch([db.prepare("SELECT source_time_ms FROM migration_public_snapshots WHERE snapshot_key='server_status_manifest'"),db.prepare("SELECT source_time_ms,payload_json FROM migration_public_snapshots WHERE snapshot_key=?").bind("server-status:"+slug)]);
 if(rows.length!==2||rows.some(r=>r.success!==true))return fail(503);
 const m=rows[0].results?.[0],r=rows[1].results?.[0],now=Date.now();
 if(!m||!Number.isSafeInteger(m.source_time_ms)||m.source_time_ms<now-90000||m.source_time_ms>now+5000)return fail(503);
 if(!r)return fail(404);
 if(r.source_time_ms!==m.source_time_ms||typeof r.payload_json!=="string"||r.payload_json.length>80000)return fail(503);
 const p=JSON.parse(r.payload_json);if(!validateServerStatus(p))return fail(503);
 const fresh=v=>v!==null&&Date.parse(v)<=now&&now-Date.parse(v)<=15*60000;
 const server={...p.server};
 if(!fresh(server.last_checked_at)||server.monitoring_paused){server.current_status="unknown";server.last_latency_ms=null;server.ssl_days_remaining=null;}
 if(!fresh(server.last_dns_check_at))server.dns_status="unknown";
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",server,checks:p.checks.filter(c=>Date.parse(c.checked_at)<=now),regions:p.regions},{headers});
}
