// Temporary public-page hosting split. Never proxy credentials to Pages.
const PUBLIC_PATHS=new Set(["/","/ativacao-de-aplicativos","/ativar-ibo-player","/ativacao-aplicativos-telegram"]);
const PAGES="https://streammonitor-cloudflare-preview.pages.dev";
export function isPublicPage(request){
 const u=new URL(request.url);
 return (request.method==="GET"||request.method==="HEAD")&&PUBLIC_PATHS.has(u.pathname)&&!request.headers.has("authorization")&&!request.headers.has("range")&&!request.headers.has("x-csrf-token")&&!request.headers.has("x-tsr-serverfn")&&!request.headers.has("x-tsr-redirect")&&!(request.headers.get("accept")||"").includes("application/json")&&[...u.searchParams.keys()].every(k=>/^utm_[a-z_]+$/.test(k)||["fbclid","gclid"].includes(k));
}
export async function servePublicPage(request,{fetcher=fetch,fallback}={}){
 if(!isPublicPage(request))return fallback(request);
 const u=new URL(request.url);const target=new URL(u.pathname,PAGES);target.search=u.search;
 try {
  // A public page can never receive a session cookie or authorization header.
  const headers=new Headers({Accept:"text/html", "Accept-Language":"pt-BR"});
  const res=await fetcher(target,{method:request.method,headers,redirect:"manual",cf:{cacheTtl:0}});
  if(res.status!==200||!res.headers.get("content-type")?.includes("text/html")||res.headers.has("set-cookie")||res.headers.has("location"))return fallback(request);
  const h=new Headers(res.headers);
  h.delete("set-cookie");h.set("Cache-Control","private, no-store");
  h.set("X-StreamMonitor-Hosting","cloudflare-pages-public");
  // Pages preview carries noindex; remove only our own preview-only indexing header
  // when eventually serving on the canonical production host.
  if(u.hostname==="streammonitor.site")h.delete("X-Robots-Tag");
  else h.set("X-Robots-Tag","noindex, nofollow");
  return new Response(res.body,{status:res.status,headers:h});
 }catch{return fallback(request);}
}
export default {async fetch(request){
 const u=new URL(request.url);
 // This build is restricted to the staging route; production DNS stays untouched.
 if(u.hostname!=="staging.streammonitor.site")return new Response("Not found",{status:404});
 return servePublicPage(request,{fallback:()=>new Response("Public hosting unavailable",{status:503,headers:{"Cache-Control":"no-store"}})});
}};
