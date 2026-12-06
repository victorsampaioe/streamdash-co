const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=(status,error)=>Response.json({error},{status,headers});
export async function nativeMcpActivity(request,env,url){
 if(request.method!=="GET")return fail(405,"read_only");if(url.search)return fail(400,"invalid_query");
 if(!env.CORE||!env.MIGRATION_DB)return fail(503,"backend_unavailable");
 const a=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!a.ok)return fail(a.status===401?401:503,"authentication_required");
 const session=await a.json(),id=session?.user?.id;
 if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return fail(401,"authentication_required");
 const db=env.MIGRATION_DB;
 const b=await db.batch([db.prepare("SELECT source_time_ms FROM migration_mcp_activity_manifest WHERE id=1"),db.prepare("SELECT id,tool,outcome,created_at FROM migration_mcp_activity_stage WHERE user_id=? ORDER BY created_at DESC,id LIMIT 50").bind(id)]);
 if(b.length!==2||b.some(x=>x.success!==true||!Array.isArray(x.results)))return fail(503,"snapshot_unavailable");
 const m=b[0].results[0],now=Date.now();
 if(!m||!Number.isSafeInteger(m.source_time_ms)||m.source_time_ms>now+5000||now-m.source_time_ms>10*60000)return fail(503,"snapshot_unavailable");
 return Response.json({mode:"STAGING_READ_ONLY",connectionAvailable:false,rows:b[1].results.map(({id,tool,outcome,created_at})=>({id,tool,outcome,created_at,detail:null,client_id:null}))},{headers});
}
