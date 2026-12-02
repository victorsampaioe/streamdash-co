import {rankNews} from "./news-vitrine-ranking";
import {newsSnapshot} from "./news-vitrine-snapshot.server";
export type NewsCategory="football"|"movie"|"series";
export type NewsArticle={title:string;url:string;source:string;seenAt:string;image:string|null;summary?:string};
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
 return items.sort((a,b)=>b.seenAt.localeCompare(a.seenAt));
}

const rssUrls:Record<NewsCategory,string[]>={
 football:["https://pox.globo.com/rss/ge/futebol/"],
 movie:["https://rss.uol.com.br/feed/cinema.xml"],
 series:["https://rss.uol.com.br/feed/cinema.xml","https://rss.uol.com.br/feed/entretenimento.xml"]
};
function xmlText(s:string){
 const clean=s.trim().replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/,"$1");
 return clean.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,m=>{
  const known:Record<string,string>={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"};
  if(known[m])return known[m];
  const n=m.startsWith("&#x")?parseInt(m.slice(3,-1),16):Number(m.slice(2,-1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):"";
 });
}
/** Short attributed metadata excerpt, not fabricated article content. */
function shortNewsSummary(value:string,title:string){
 const text=xmlText(value.replace(/<[^>]*>/g," ")).replace(/\s+/g," ").trim();
 if(!text||text.toLowerCase()===title.toLowerCase())return undefined;
 const words=text.split(" ").slice(0,24).join(" ");
 const short=words.length>210?words.slice(0,211).replace(/\s+\S*$/,""):words;
 return short.length<text.length?short.replace(/[.,;:\s]+$/,"")+"…":short;
}
function rssDate(s:string){
 const months:Record<string,string>={jan:"Jan",fev:"Feb",mar:"Mar",abr:"Apr",mai:"May",jun:"Jun",jul:"Jul",ago:"Aug",set:"Sep",out:"Oct",nov:"Nov",dez:"Dec"};
 return Date.parse(s.replace(/^[^,]+,\s*/,"").replace(/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/gi,m=>months[m.toLowerCase()]));
}
export function parsePublisherRss(xml:string,category:NewsCategory,now=Date.now()):NewsArticle[]{
 if(xml.length>1500000||!/<rss\b/i.test(xml)||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("rss_invalid");
 const items:NewsArticle[]=[];
 for(const m of [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,100)){
  const row=m[1],get=(tag:string)=>xmlText(row.match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","i"))?.[1]||"");
  const title=get("title").replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim().slice(0,240);
  const url=safeUrl(get("link")),at=rssDate(get("pubDate"));
  if(!title||!url||!Number.isFinite(at)||at>now+300000||at<now-72*3600000)continue;
  const series=/\b(série|séries|temporada|temporadas|episódio|episódios|minissérie|minisséries|seriado|seriados)\b/i.test(title);
  if(category==="series"&&!series||category==="movie"&&series&&!/\bfilme[s]?\b/i.test(title))continue;
  const desc=get("description");
  const media=row.match(/<media:content\b[^>]*\burl=["']([^"']+)["']/i)?.[1]||row.match(/<media:thumbnail\b[^>]*\burl=["']([^"']+)["']/i)?.[1]||desc.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  items.push({title,url,source:new URL(url).hostname,seenAt:new Date(at).toISOString(),image:safeUrl(media?xmlText(media):null),summary:shortNewsSummary(desc,title)});
 }
 return items;
}
async function loadPublisherNews(category:NewsCategory):Promise<Feed>{
 const responses=await Promise.allSettled(rssUrls[category].map(async url=>{
  const r=await fetch(url,{headers:{Accept:"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(10000),redirect:"error"});
  if(!r.ok)throw Error("rss_unavailable");
  return parsePublisherRss(await r.text(),category);
 }));
 const seen=new Set<string>();
 const items=rankNews(category,responses.flatMap(r=>r.status==="fulfilled"?r.value:[]).sort((a,b)=>b.seenAt.localeCompare(a.seenAt)).filter(a=>{if(seen.has(a.url))return false;seen.add(a.url);return true}));
 if(!items.length)throw Error("rss_empty");
 const feed:Feed={category,items,fetchedAt:Date.now()};
 cache.set(category,feed);return feed;
}

export async function loadAdminNews(category:NewsCategory):Promise<{ok:true;feed:Feed}|{ok:false;error:"news_rate_limited"|"news_unavailable"}>{
 const now=Date.now(),old=cache.get(category);
 const snapshot=():Feed|null=>{
  const stored=newsSnapshot[category];
  const items=rankNews(category,stored.items.filter(a=>Date.parse(a.seenAt)<=now+300000&&Date.parse(a.seenAt)>now-72*3600000).map(a=>({...a})));
  return items.length?{category,items,fetchedAt:stored.fetchedAt,stale:true}:null;
 };
 if(old&&now-old.fetchedAt<900000)return {ok:true,feed:old};
 try{
  if(now<blockedUntil)throw Error("news_rate_limited");
  let task=pending.get(category);
  if(!task){
   task=(async()=>{
    // Prefer the tested publisher feeds; GDELT is an additional source.
    try{return await loadPublisherNews(category)}catch{}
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
    const items=rankNews(category,normalizeAdminNews(JSON.parse(raw)));
    if(!items.length)return loadPublisherNews(category);
    const feed:Feed={category,items,fetchedAt:Date.now()};
    cache.set(category,feed);return feed;
   })();
   pending.set(category,task);
   void task.finally(()=>{if(pending.get(category)===task)pending.delete(category)}).catch(()=>{});
  }
  return {ok:true,feed:await task};
 }catch(error){
  if(old&&Date.now()-old.fetchedAt<86400000)return {ok:true,feed:{...old,stale:true}};
  const saved=snapshot();if(saved)return {ok:true,feed:saved};
  return {ok:false,error:error instanceof Error&&error.message==="news_rate_limited"?"news_rate_limited":"news_unavailable"};
 }
}
