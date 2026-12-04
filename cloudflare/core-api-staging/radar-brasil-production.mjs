import {readRadarBrasilAggregate} from "./radar-brasil.mjs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=status=>Response.json({error:"unavailable"},{status,headers});
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.hostname!=="streammonitor.site"||url.pathname!=="/api/radar-brasil"||url.search)return fail(404);
 if(request.method!=="GET")return fail(405);
 if(request.headers.get("sec-fetch-site")==="cross-site")return fail(403);
 const auth=request.headers.get("authorization")||"",key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(auth)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))return fail(401);
 try{
 // Reuse the already deployed Radar DNS entitlement/ownership check via private service binding.
 // Only the verification flag is consumed. No account data is cached or returned.
 const r=await env.DNS_HISTORY.fetch(new Request("https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/radar/mine",{headers:{Authorization:auth,"x-sm-public-key":key,Accept:"application/json"},redirect:"error"}));
 if(!r.ok)return fail([401,403,404].includes(r.status)?r.status:503);
 const verified=await r.json();
 if(verified?.verifiedOwnership!==true||!Array.isArray(verified.servers))return fail(503);
 // Cache only the identical aggregate after authorization, never a user-specific response.
 const cacheKey=new Request("https://streammonitor.site/api/radar-brasil?aggregate-cache-v1=1");
 const cached=await caches.default.match(cacheKey);
 if(cached)return new Response(cached.body,{status:200,headers:{...headers,"Content-Type":"application/json"}});
 const result=await readRadarBrasilAggregate(env);
 if(result.ok){const body=await result.text();await caches.default.put(cacheKey,new Response(body,{headers:{"Cache-Control":"public, max-age=45","Content-Type":"application/json"}})).catch(()=>{});return new Response(body,{headers:{...headers,"Content-Type":"application/json"}});}
 return result;
 }catch{return fail(503);}
}};
