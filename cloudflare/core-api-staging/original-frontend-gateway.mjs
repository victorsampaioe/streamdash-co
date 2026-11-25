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
export default {
 async fetch(request, env) {
   const url=new URL(request.url);
   if(url.protocol!=="https:" || url.hostname!=="staging.streammonitor.site" || request.headers.has("authorization"))return fail(404);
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
