export type NewsCategory="football"|"movie"|"series";
export type NewsArticle={title:string;url:string;source:string;seenAt:string;image:string|null};
type Feed={category:NewsCategory;items:NewsArticle[];fetchedAt:number;stale?:boolean};
const queries:Record<NewsCategory,string>={
 football:'(football OR soccer OR "transfer market") sourcelang:portuguese sourcecountry:brazil',
 movie:'(cinema OR "movie premiere" OR "film release" OR "box office") sourcelang:portuguese sourcecountry:brazil',
 series:'("television series" OR "TV series" OR "new season" OR "streaming series") sourcelang:portuguese sourcecountry:brazil'
};
const cache=new Map<NewsCategory,Feed>(),pending=new Map<NewsCategory,Promise<Feed>>();
let nextFetch=0,blockedUntil=0;
const safeUrl=(v:unknown)=>{if(typeof v!=="string")return null;try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null}catch{return null}};
export function normalizeAdminNews(raw:unknown,now=Date.now()):NewsArticle[]{
 const rows=(raw as {articles?:unknown})?.articles;
 if(!Array.isArray(rows))throw Error("news_invalid_response");
 const seen=new Set<string>(),titles=new Set<string>(),items:NewsArticle[]=[];
 for(const a of rows.slice(0,80)){
  if(!a||typeof a.title!=="string")continue;
  const title=a.title.replace(/\s+/g," ").trim().slice(0,240),url=safeUrl(a.url);
  if(!title||!url||seen.has(url)||titles.has(title.toLowerCase())||typeof a.seendate!=="string"||!/^\d{8}T\d{6}Z$/.test(a.seendate))continue;
  const d=a.seendate,at=Date.parse(d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6,8)+"T"+d.slice(9,11)+":"+d.slice(11,13)+":"+d.slice(13,15)+"Z");
  if(!Number.isFinite(at)||at>now+300000||at<now-72*3600000)continue;
  seen.add(url);titles.add(title.toLowerCase());
  items.push({title,url,source:new URL(url).hostname,seenAt:new Date(at).toISOString(),image:safeUrl(a.socialimage)});
 }
 return items.sort((a,b)=>b.seenAt.localeCompare(a.seenAt)).slice(0,25);
}
export async function loadAdminNews(category:NewsCategory):Promise<{ok:true;feed:Feed}|{ok:false;error:"news_rate_limited"|"news_unavailable"}>{
 const now=Date.now(),old=cache.get(category);
 if(old&&now-old.fetchedAt<900000)return {ok:true,feed:old};
 try{
  if(now<blockedUntil)throw Error("news_rate_limited");
  let task=pending.get(category);
  if(!task){
   task=(async()=>{
    const slot=Math.max(Date.now(),nextFetch);nextFetch=slot+6000;
    if(slot-Date.now()>15000)throw Error("news_rate_limited");
    if(slot>Date.now())await new Promise(resolve=>setTimeout(resolve,slot-Date.now()));
    if(Date.now()<blockedUntil)throw Error("news_rate_limited");
    const u=new URL("https://api.gdeltproject.org/api/v2/doc/doc");
    u.search=new URLSearchParams({query:queries[category],mode:"ArtList",format:"json",maxrecords:"50",timespan:"3d",sort:"DateDesc"}).toString();
    // Never forward the user's session or API credentials to the news provider.
    const r=await fetch(u,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(18000),redirect:"error"});
    const raw=await r.text();
    if(r.status===429||/limit requests|too many requests|rate limit/i.test(raw.slice(0,500))){blockedUntil=Date.now()+300000;throw Error("news_rate_limited")}
    if(!r.ok||raw.length>1000000)throw Error("news_unavailable");
    const feed:Feed={category,items:normalizeAdminNews(JSON.parse(raw)),fetchedAt:Date.now()};
    cache.set(category,feed);return feed;
   })();
   pending.set(category,task);
   void task.finally(()=>{if(pending.get(category)===task)pending.delete(category)}).catch(()=>{});
  }
  return {ok:true,feed:await task};
 }catch(error){
  if(old&&Date.now()-old.fetchedAt<86400000)return {ok:true,feed:{...old,stale:true}};
  return {ok:false,error:error instanceof Error&&error.message==="news_rate_limited"?"news_rate_limited":"news_unavailable"};
 }
}
