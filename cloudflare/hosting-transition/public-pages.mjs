// Temporary public-page hosting split. Never proxy credentials to Pages.
const PUBLIC_PATHS=new Set(["/","/ativacao-de-aplicativos","/ativar-ibo-player","/ativacao-aplicativos-telegram"]);
const PAGES="https://streammonitor-cloudflare-preview.pages.dev";
const LEGACY="https://streamdash-co.lovable.app";
export function assetManifest(html){return [...new Set(Array.from(html.matchAll(/(?:src|href)=["\'](\/assets\/[^"\']+\.(?:js|css)(?:\?[^"\']*)?)["\']/g),m=>m[1]))].sort();}
export function matchingAssets(a,b){const x=assetManifest(a),y=assetManifest(b);return x.length>0&&JSON.stringify(x)===JSON.stringify(y);}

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
  const legacy=new URL(u.pathname,LEGACY);legacy.search=u.search;
  // Compare current HTML manifests on every candidate request. Never forward session data.
  const opts={method:"GET",headers,redirect:"manual",cf:{cacheTtl:0}};
  const [res,baseline]=await Promise.all([fetcher(target,opts),fetcher(legacy,opts)]);
  if(res.status!==200||!res.headers.get("content-type")?.includes("text/html")||res.headers.has("set-cookie")||res.headers.has("location"))return fallback(request);
  if(baseline.status!==200||!baseline.headers.get("content-type")?.includes("text/html")||baseline.headers.has("location"))return fallback(request);
  const [html,legacyHtml]=await Promise.all([res.text(),baseline.text()]);
  if(!matchingAssets(html,legacyHtml))return fallback(request);
  const h=new Headers(res.headers);
  h.delete("set-cookie");h.set("Cache-Control","private, no-store");
  h.set("X-StreamMonitor-Hosting","cloudflare-pages-public");
  // Pages preview carries noindex; remove only our own preview-only indexing header
  // when eventually serving on the canonical production host.
  if(u.hostname==="streammonitor.site")h.delete("X-Robots-Tag");
  else h.set("X-Robots-Tag","noindex, nofollow");
  h.delete("content-length");h.delete("content-encoding");h.delete("etag");
  return new Response(request.method==="HEAD"?null:html,{status:res.status,headers:h});
 }catch{return fallback(request);}
}
export default {async fetch(request){
 const u=new URL(request.url);
 // This build is restricted to the staging route; production DNS stays untouched.
 if(u.hostname!=="staging.streammonitor.site")return new Response("Not found",{status:404});
 return servePublicPage(request,{fallback:()=>new Response("Public hosting unavailable",{status:503,headers:{"Cache-Control":"no-store"}})});
}};
