// Transitional, staging-only bridge to our existing production login handler.
// This is NOT an independent authentication provider. No new users or sessions
// are created by this Worker. The established backend remains authoritative.
const STAGE_ORIGIN="https://staging.streammonitor.site";
const LEGACY_LOGIN="https://streamdash-co.lovable.app/api/public/login";
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
function json(status,error){return Response.json({error},{status,headers});}
export async function handleLoginBridge(request,fetcher=fetch){
 const url=new URL(request.url);
 if(url.origin!==STAGE_ORIGIN||url.pathname!=="/api/public/login"||url.search)return json(404,"not_found");
 if(request.method!=="POST")return json(405,"method_not_allowed");
 if(request.headers.get("origin")!==STAGE_ORIGIN||request.headers.get("sec-fetch-site")==="cross-site")return json(403,"origin_denied");
 if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("content-type")||""))return json(415,"invalid_content_type");
 const declared=Number(request.headers.get("content-length")||0);
 if(!Number.isFinite(declared)||declared>4096)return json(413,"request_too_large");
 const reader=request.body?.getReader();if(!reader)return json(400,"invalid_request");
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return json(413,"request_too_large")}chunks.push(value)}}catch{return json(400,"invalid_request")}
 const body=new Uint8Array(size);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength;}
 try{JSON.parse(new TextDecoder().decode(body))}catch{return json(400,"invalid_request")}
 // No client cookies, bearer headers, forwarding headers or arbitrary upstream.
 // Do not follow redirects, repeat login attempts, cache, or log request bodies.
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
 try {
  const result=await fetcher(LEGACY_LOGIN,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json","Origin":STAGE_ORIGIN},body,redirect:"manual",signal:controller.signal,cf:{cacheTtl:0}});
  if(![200,400,401,403,413,415,429,503].includes(result.status)||!result.headers.get("content-type")?.includes("application/json")||result.headers.has("location")||result.headers.has("set-cookie"))return json(503,"backend_unavailable");
  const out=new Headers(headers);
  const retry=result.headers.get("retry-after");if(retry&&/^\d{1,6}$/.test(retry))out.set("Retry-After",retry);
  return new Response(result.body,{status:result.status,headers:out});
 }catch{return json(503,"backend_unavailable")}finally{clearTimeout(timer);body.fill(0)}
}
export default {async fetch(request){return handleLoginBridge(request);}};
