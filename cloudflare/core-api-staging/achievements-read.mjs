const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=(status,error)=>Response.json({error},{status,headers});
export async function nativeAchievements(request,env,url){
 if(request.method!=="GET")return fail(405,"read_only");
 if(url.search)return fail(400,"invalid_query");
 if(!env.CORE||!env.MIGRATION_DB)return fail(503,"backend_unavailable");
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503,"authentication_required");
 const s=await auth.json(),id=s?.user?.id;
 if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return fail(401,"authentication_required");
 const db=env.MIGRATION_DB;
 const [m,c,u]=await db.batch([db.prepare("SELECT source_time_ms,catalog_count,unlocked_count FROM migration_achievement_manifest WHERE id=1"),db.prepare("SELECT code,emoji,title,description FROM migration_achievement_catalog ORDER BY code LIMIT 101"),db.prepare("SELECT achievement_code,unlocked_at,server_id FROM migration_achievement_unlocked WHERE user_id=? ORDER BY unlocked_at DESC LIMIT 5001").bind(id)]);
 if([m,c,u].some(r=>r?.success!==true||!Array.isArray(r.results)))return fail(503,"snapshot_unavailable");
 const manifest=m.results[0],now=Date.now();
 if(!manifest||!Number.isSafeInteger(manifest.source_time_ms)||manifest.source_time_ms>now+5000||now-manifest.source_time_ms>10*60000||manifest.catalog_count!==c.results.length||c.results.length>100||u.results.length>5000)return fail(503,"snapshot_unavailable");
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",catalog:c.results,unlocked:u.results},{headers});
}
