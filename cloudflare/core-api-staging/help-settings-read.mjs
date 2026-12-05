import {validHelp} from "../migration-sandbox/help-settings-contract.mjs";
const h={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=(status,error)=>Response.json({error},{status,headers:h});
export async function nativeHelpSettings(request,env,url){
 if(request.method!=="GET")return fail(405,"read_only");
 if(url.search)return fail(400,"invalid_query");
 if(!env.CORE||!env.MIGRATION_DB)return fail(503,"backend_unavailable");
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503,"authentication_required");
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return fail(401,"authentication_required");
 const db=env.MIGRATION_DB;
 const result=await db.batch([
 db.prepare("SELECT source_time_ms,owner_count FROM migration_help_settings_manifest WHERE id=1"),
 db.prepare("SELECT payload_json FROM migration_help_settings_private WHERE owner_id=?").bind(id),
 db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_servers' AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')"),
 db.prepare("SELECT server_id AS id,name FROM migration_servers_stage s WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id) ORDER BY name LIMIT 401").bind(id)
 ]);
 if(result.length!==4||result.some(x=>x.success!==true||!Array.isArray(x.results)))return fail(503,"snapshot_unavailable");
 const [m,p,a,servers]=result.map(x=>x.results),now=Date.now();
 if(!m[0]||!Number.isSafeInteger(m[0].source_time_ms)||m[0].source_time_ms>now+5000||now-m[0].source_time_ms>10*60000||!a.length||servers.length>400)return fail(503,"snapshot_unavailable");
 const data=p.length?JSON.parse(p[0].payload_json):{settings:null,legacy:null,selected:[]};
 if(!data||!(data.settings===null||validHelp(data.settings,true))||!(data.legacy===null||validHelp(data.legacy,false))||!Array.isArray(data.selected))return fail(503,"snapshot_invalid");
 const owned=new Set(servers.map(x=>x.id));
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",account:{userId:id,settings:data.settings,legacy:data.legacy,servers,selected:data.selected.filter(x=>owned.has(x))}},{headers:h});
}
