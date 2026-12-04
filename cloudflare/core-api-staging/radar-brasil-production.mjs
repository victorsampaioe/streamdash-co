import {readRadarBrasilAggregate} from "./radar-brasil.mjs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const fail=(status,error="unavailable")=>Response.json({error},{status,headers});
// Existing production login authority; no new storage or credentials.
const AUTH_ORIGIN="https://yiwyfiaqehhmngqngxvx.supabase.co";
const ALLOWED_ORIGINS=new Set(["https://streammonitor.site","https://www.streammonitor.site"]);
export async function handleRadarBrasil(request,env,{fetchImpl=fetch,cache=globalThis.caches?.default}={}){
 const url=new URL(request.url);
 if(!["streammonitor.site","streammonitor-radar-brasil.victorsampaio133.workers.dev"].includes(url.hostname)||url.pathname!=="/api/radar-brasil"||url.search)return fail(404);
 if(request.method!=="GET")return fail(405);
 if(request.headers.get("sec-fetch-site")==="cross-site"&&!ALLOWED_ORIGINS.has(request.headers.get("origin")||""))return fail(403);
 const auth=request.headers.get("authorization")||"",key=request.headers.get("x-sm-public-key")||"";
 if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(auth)||!/^[A-Za-z0-9._-]{15,4096}$/.test(key))return fail(401,"login_required");
 const authHeaders={Authorization:auth,apikey:key,Accept:"application/json"};
 try{
  const user=await fetchImpl(AUTH_ORIGIN+"/auth/v1/user",{headers:authHeaders,redirect:"manual",signal:AbortSignal.timeout(6000),cf:{cacheTtl:0,cacheEverything:false}});
  if(!user.ok)return fail(user.status===401||user.status===403?401:503,"session_verification_failed");
  const identity=await user.json();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identity?.id||""))return fail(401,"login_required");
  // The same live, auth.uid()-scoped RPC as Radar DNS, without querying individual servers.
  const access=await fetchImpl(AUTH_ORIGIN+"/rest/v1/rpc/radar_current_user_entitled",{method:"POST",headers:{...authHeaders,"Content-Type":"application/json"},body:"{}",redirect:"manual",signal:AbortSignal.timeout(6000),cf:{cacheTtl:0,cacheEverything:false}});
  if(!access.ok)return fail(access.status===401?401:503,"entitlement_verification_failed");
  const entitled=await access.json();
  if(entitled!==true)return fail(entitled===false?403:503,"active_plan_required");
 }catch{return fail(503,"authorization_unavailable");}
 // Cache failures must never prevent a validated request from reading D1.
 const cacheKey=new Request("https://streammonitor.site/api/radar-brasil?aggregate-cache-v2=1");
 try{const hit=await cache?.match(cacheKey);if(hit)return new Response(hit.body,{status:200,headers:{...headers,"Content-Type":"application/json"}});}catch{}
 try{
  const result=await readRadarBrasilAggregate(env);
  if(!result.ok)return fail(503,"aggregate_unavailable");
  const body=await result.text();
  try{await cache?.put(cacheKey,new Response(body,{headers:{"Cache-Control":"public, max-age=45","Content-Type":"application/json"}}));}catch{}
  return new Response(body,{status:200,headers:{...headers,"Content-Type":"application/json"}});
 }catch{return fail(503,"aggregate_unavailable");}
}


// Dedicated HTTPS endpoint avoids the legacy hosting router returning an HTML shell.
export async function serveRadarBrasil(request,env,options){
 const origin=request.headers.get("origin")||"";
 const url=new URL(request.url);
 if(origin&&!ALLOWED_ORIGINS.has(origin))return fail(403,"origin_denied");
 const cors=new Headers(origin?{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Authorization, X-SM-Public-Key","Access-Control-Max-Age":"600"}:{});
 if(request.method==="OPTIONS"){
  if(!origin||url.pathname!=="/api/radar-brasil"||url.search)return fail(400);
  return new Response(null,{status:204,headers:cors});
 }
 const result=await handleRadarBrasil(request,env,options);
 const out=new Headers(result.headers);
 cors.forEach((v,k)=>out.set(k,v));
 return new Response(result.body,{status:result.status,headers:out});
}
export default {fetch(request,env){return serveRadarBrasil(request,env)}};
