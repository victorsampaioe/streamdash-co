import {validPage,validStatus,validServer} from "../migration-sandbox/page-settings-contract.mjs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=(status,error)=>Response.json({error},{status,headers});
export async function nativePageSettings(request,env,url){
 if(request.method!=="GET")return fail(405,"read_only");if(url.search)return fail(400,"invalid_query");
 if(!env.CORE||!env.MIGRATION_DB)return fail(503,"backend_unavailable");
 const r=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!r.ok)return fail(r.status===401?401:503,"authentication_required");
 const session=await r.json(),id=session?.user?.id;
 if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return fail(401,"authentication_required");
 const db=env.MIGRATION_DB;
 const b=await db.batch([db.prepare("SELECT source_time_ms FROM migration_page_settings_manifest WHERE id=1"),db.prepare("SELECT payload_json FROM migration_page_settings_private WHERE owner_id=?").bind(id)]);
 if(b.length!==2||b.some(x=>x.success!==true||!Array.isArray(x.results)))return fail(503,"snapshot_unavailable");
 const m=b[0].results[0],row=b[1].results[0],now=Date.now();
 if(!m||!Number.isSafeInteger(m.source_time_ms)||m.source_time_ms>now+5000||now-m.source_time_ms>10*60000)return fail(503,"snapshot_unavailable");
 const p=row?JSON.parse(row.payload_json):{page:null,status:null,servers:[]};
 if(!p||!(p.page===null||validPage(p.page))||!(p.status===null||validStatus(p.status))||!Array.isArray(p.servers)||p.servers.length>1000||p.servers.some(s=>!validServer(s)))return fail(503,"snapshot_invalid");
 return Response.json({mode:"STAGING_READ_ONLY",page:p.page,status:p.status?{...p.status,owner_id:id}:null,servers:p.servers},{headers});
}
