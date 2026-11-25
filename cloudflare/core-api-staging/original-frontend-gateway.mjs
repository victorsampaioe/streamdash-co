// Same-origin gateway for the original application's Cloudflare migration.
// Deploy only on the staging hostname, using the existing private CORE service.
// No production DNS, no public worker.dev endpoint, no arbitrary proxying.
const API = new Map([
  ["/cf-api/auth/me", ["GET", "/auth/me"]],
  ["/cf-api/auth/csrf", ["GET", "/auth/csrf"]],
  ["/cf-api/auth/request", ["POST", "/auth/request"]],
  ["/cf-api/auth/password", ["POST", "/auth/password"]],
  ["/cf-api/auth/logout", ["POST", "/auth/logout"]],
  ["/cf-api/v1/account", ["GET", "/v1/account"]],
  ["/cf-api/v1/account/access", ["GET", "/v1/account/access"]],
  ["/cf-api/v1/account/finance", ["GET", "/v1/account/finance"]],
  ["/cf-api/v1/profile", ["GET", "/v1/profile"]],
  ["/cf-api/v1/servers", ["GET", "/v1/servers"]],
  ["/cf-api/v1/subscriptions", ["GET", "/v1/subscriptions"]],
  ["/cf-api/v1/payments", ["GET", "/v1/payments"]],
  ["/cf-api/v1/admin/summary", ["GET", "/v1/admin/summary"]],
]);
const PRIVATE = {"Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer", "X-Robots-Tag":"noindex, nofollow", "X-Content-Type-Options":"nosniff"};
const fail=(status)=>Response.json({error:"unavailable"},{status,headers:PRIVATE});
// Read only, session identity verified by the private core; never select Telegram targets.
async function alertChannels(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json();
 const id=s?.user?.id;
 if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))return fail(401);
 const db=env.MIGRATION_DB;
 if(!db)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_alert_channels' AND status='metadata_synced' AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const result=await db.prepare("SELECT channel_id,name,enabled FROM migration_alert_channels_stage a WHERE owner_id=? AND kind='telegram' AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='alert_channels' AND t.source_id=a.channel_id) ORDER BY channel_id LIMIT 201").bind(id).all();
 if(!result.success||!Array.isArray(result.results)||result.results.length>200)return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",synced_at:sync.last_checked_at,channels:result.results.map(({channel_id,name,enabled})=>({channel_id,name,enabled}))},{headers:PRIVATE});
}

// Administrative read model: authorize through the private core before D1 access.
async function telegramOutbox(request,env,url){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const s=await auth.json();
 if(!s?.user?.id||!Array.isArray(s.roles)||!s.roles.includes("admin"))return fail(403);
 const db=env.MIGRATION_DB;
 if(!db)return fail(503);
 const sync=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module='auto_shadow_telegram_outbox' AND status='metadata_synced' AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(!sync)return fail(503);
 const active=" WHERE NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='telegram_outbox' AND t.source_id=o.outbox_id)";
 const [counts,recent]=await db.batch([db.prepare("SELECT status,count(*) total FROM migration_telegram_outbox_stage o"+active+" GROUP BY status ORDER BY status"),db.prepare("SELECT outbox_id,status,source,attempts,created_at,delivered_at FROM migration_telegram_outbox_stage o"+active+" ORDER BY created_at DESC LIMIT 100")]);
 if(!counts.success||!recent.success||!Array.isArray(counts.results)||!Array.isArray(recent.results))return fail(503);
 return Response.json({ok:true,mode:"STAGING_READ_ONLY",synced_at:sync.last_checked_at,counts:counts.results.map(({status,total})=>({status,total})),recent:recent.results.map(({outbox_id,status,source,attempts,created_at,delivered_at})=>({outbox_id,status,source,attempts,created_at,delivered_at}))},{headers:PRIVATE});
}

export default {
 async fetch(request, env) {
   const url=new URL(request.url);
   if(url.protocol!=="https:" || url.hostname!=="staging.streammonitor.site" || request.headers.has("authorization"))return fail(404);
   if(url.pathname==="/cf-api/v1/alert-channels"){try{return await alertChannels(request,env,url);}catch{return fail(503);}}
   if(url.pathname==="/cf-api/v1/admin/telegram-outbox"){try{return await telegramOutbox(request,env,url);}catch{return fail(503);}}
   const route=API.get(url.pathname);
   const confirmation=url.pathname==="/auth/consume" && ["GET","POST"].includes(request.method);
   const welcome=url.pathname==="/auth/welcome" && request.method==="GET";
   if(!route&&!confirmation&&!welcome)return fail(404);
   if(route&&request.method!==route[0])return fail(405);
   if(request.method==="POST" && (url.search || request.headers.get("sec-fetch-site")==="cross-site"))return fail(403);
   if(route&&url.pathname!=="/cf-api/v1/servers"&&url.search)return fail(400);
   try {
     const upstream=new URL(route?route[1]:url.pathname,url.origin);
     upstream.search=url.search;
     const response=await env.CORE.fetch(new Request(upstream,request));
     const headers=new Headers(response.headers);
     for(const [k,v] of Object.entries(PRIVATE))headers.set(k,v);
     if(welcome){return new Response(null,{status:303,headers:{...PRIVATE,Location:response.status===200?"/app":"/auth"}});}
     const loc=headers.get("location");
     if(loc){
       const dest=new URL(loc,url.origin);
       if(dest.origin!==url.origin||!["/auth/welcome","/auth/login","/dashboard"].includes(dest.pathname))return fail(502);
       headers.set("location",dest.pathname==="/dashboard"?"/app":dest.pathname==="/auth/login"?"/auth":"/auth/welcome");
     }
     return new Response(response.body,{status:response.status,headers});
   }catch{return fail(503);}
 }
};
