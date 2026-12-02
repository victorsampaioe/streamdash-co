// Admin-only news preview. No database writes, no API key for GDELT.
const LEGACY_AUTH="https://yiwyfiaqehhmngqngxvx.supabase.co";
const QUERIES={
 football:'(football OR soccer OR "Brazilian football" OR "transfer market") sourcelang:portuguese sourcecountry:brazil',
 movie:'(cinema OR "movie premiere" OR "film release" OR "box office") sourcelang:portuguese sourcecountry:brazil',
 series:'("television series" OR "TV series" OR "new season" OR "streaming series") sourcelang:portuguese sourcecountry:brazil'
};
const SITE="https://streammonitor.site",DIRECT="https://streammonitor-news-vitrine.victorsampaio133.workers.dev";
const headers={"Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey","Vary":"Origin","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const safeUrl=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null}catch{return null}};
export function normalizeNews(raw){
 if(!Array.isArray(raw?.articles))throw Error("invalid_news_response");
 const seen=new Set(),titles=new Set(),items=[];
 for(const a of raw.articles.slice(0,80)){
  if(!a||typeof a.title!=="string"||typeof a.url!=="string")continue;
  const title=a.title.replace(/\s+/g," ").trim().slice(0,240),url=safeUrl(a.url);
  if(!title||!url||seen.has(url)||titles.has(title.toLowerCase()))continue;
  if(!/^\d{8}T\d{6}Z$/.test(a.seendate||""))continue;
  const date=a.seendate,at=Date.parse(date.slice(0,4)+"-"+date.slice(4,6)+"-"+date.slice(6,8)+"T"+date.slice(9,11)+":"+date.slice(11,13)+":"+date.slice(13,15)+"Z");
  if(!Number.isFinite(at)||at>Date.now()+300000||at<Date.now()-72*3600000)continue;
  seen.add(url);titles.add(title.toLowerCase());
  items.push({title,url,source:new URL(url).hostname,seenAt:new Date(at).toISOString(),image:safeUrl(a.socialimage)});
 }
 return items.sort((a,b)=>b.seenAt.localeCompare(a.seenAt)).slice(0,25);
}
async function admin(request,env){
 const auth=request.headers.get("authorization")||"",key=request.headers.get("apikey")||"";
 if(!/^Bearer [^\s]+$/.test(auth)||auth.length>8192||key.length<20||key.length>1024)return 401;
 const h={Authorization:auth,apikey:key};
 const user=await fetch(LEGACY_AUTH+"/auth/v1/user",{headers:h,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(user.status===401||user.status===403)return 401;
 if(!user.ok)return 503;
 const u=await user.json();
 if(!/^[0-9a-f-]{36}$/i.test(u?.id||""))return 401;
 const role=await fetch(LEGACY_AUTH+"/rest/v1/rpc/has_role",{method:"POST",headers:{...h,"Content-Type":"application/json"},body:JSON.stringify({_user_id:u.id,_role:"admin"}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!role.ok)return 503;
 return await role.json()===true?200:403;
}
const active=new Map();
let nextFetch=0;
async function load(category,request,ctx){
 const cache=caches.default,cacheKey=new Request("https://streammonitor.site/api/admin/news-vitrine/cache-v1/"+category);
 const saved=await cache.match(cacheKey);
 const previous=saved?await saved.json():null;
 if(previous&&Date.now()-previous.fetchedAt<15*60000)return previous;
 const blocked=await cache.match(new Request(cacheKey.url+"/backoff"));
 if(blocked){if(previous)return {...previous,stale:true};throw Error("news_rate_limited");}
 if(active.has(category))return active.get(category);
 const task=(async()=>{
  const now=Date.now();const slot=Math.max(now,nextFetch);nextFetch=slot+5500;
  if(slot-now>17000)throw Error("rate_limited");
  if(slot>now)await new Promise(resolve=>setTimeout(resolve,slot-now));
  const url=new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  for(const [k,v] of Object.entries({query:QUERIES[category],mode:"ArtList",format:"json",maxrecords:"50",timespan:"3d",sort:"DateDesc"}))url.searchParams.set(k,v);
  const r=await fetch(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(25000)});
  const raw=await r.text();
  if(r.status===429||/limit requests|too many requests|rate limit/i.test(raw.slice(0,400))){await cache.put(new Request(cacheKey.url+"/backoff"),new Response("rate_limited",{headers:{"Cache-Control":"public,max-age=300"}})).catch(()=>{});throw Error("news_rate_limited");}
  if(!r.ok)throw Error("news_upstream_unavailable");if(raw.length>1000000)throw Error("news_response_too_large");
  const body={category,items:normalizeNews(JSON.parse(raw)),fetchedAt:Date.now()};
  ctx.waitUntil(cache.put(cacheKey,Response.json(body,{headers:{"Cache-Control":"public,max-age=86400"}})).catch(()=>{}));
  return body;
 })();
 active.set(category,task);
 try{return await task}catch(error){if(previous&&Date.now()-previous.fetchedAt<86400000)return {...previous,stale:true};throw error}finally{active.delete(category)}
}
export default {async fetch(request,env,ctx){
 const u=new URL(request.url);
 if(![SITE,DIRECT].includes(u.origin)||u.pathname!=="/api/admin/news-vitrine")return reply({error:"not_found"},404);
 const origin=request.headers.get("origin");
 if(origin&&origin!==SITE||u.origin===DIRECT&&origin!==SITE)return reply({error:"origin_denied"},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(request.method!=="GET")return reply({error:"method_not_allowed"},405);
 const category=u.searchParams.get("category");
 if(u.searchParams.size!==1||!Object.hasOwn(QUERIES,category||""))return reply({error:"invalid_category"},400);
 let status;
 try{status=await admin(request,env)}catch{return reply({error:"auth_unavailable"},503)}
 try{
  if(status!==200)return reply({error:status===401?"authentication_required":status===403?"admin_only":"auth_unavailable"},status);
  return reply(await load(category,request,ctx));
 }catch(error){return reply({error:error?.message==="news_rate_limited"?"news_rate_limited":"news_unavailable"},503)}
}};
