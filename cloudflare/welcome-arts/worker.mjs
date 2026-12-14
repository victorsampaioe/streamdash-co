const AUTH_ORIGIN="https://yiwyfiaqehhmngqngxvx.supabase.co";
const ALLOWED=new Set(["https://streammonitor.site","https://www.streammonitor.site","https://staging.streammonitor.site","https://streammonitor-cloudflare-preview.pages.dev","https://streamdash-co.lovable.app"]);
const KEYS={basquete:"welcome-demo/2026-12-14/basquete.webp",filmes:"welcome-demo/2026-12-14/enfeiticadas.webp"};
const LIMIT=10*1024*1024;
async function isAdmin(request){
 const authorization=request.headers.get("authorization")||"",apikey=request.headers.get("apikey")||"";
 if(!authorization.startsWith("Bearer ")||apikey.length<20||apikey.length>512)return false;
 const headers={authorization,apikey,"content-type":"application/json"};
 try{
  const auth=await fetch(AUTH_ORIGIN+"/auth/v1/user",{headers,signal:AbortSignal.timeout(5000)});
  if(!auth.ok)return false;
  const user=await auth.json();
  if(typeof user?.id!=="string"||!user.id)return false;
  const r=await fetch(AUTH_ORIGIN+"/rest/v1/rpc/has_role",{method:"POST",headers,body:JSON.stringify({_user_id:user.id,_role:"admin"}),signal:AbortSignal.timeout(5000)});
  return r.ok&&await r.json()===true;
 }catch{return false;}
}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin")||"";
 const cors={"Vary":"Origin","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 if(ALLOWED.has(origin))Object.assign(cors,{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET,HEAD,PUT,OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Max-Age":"600"});
 const json=(data,status=200)=>Response.json(data,{status,headers:cors});
 const m=/^\/arts\/(basquete|filmes)$/.exec(url.pathname);
 if(!m)return json({error:"not_found"},404);
 const key=KEYS[m[1]];
 if(request.method==="OPTIONS")return ALLOWED.has(origin)?new Response(null,{status:204,headers:cors}):json({error:"origin_not_allowed"},403);
 if(!env.ARTS)return json({error:"storage_unavailable"},503);
 if(request.method==="GET"||request.method==="HEAD"){
  const object=request.method==="HEAD"?await env.ARTS.head(key):await env.ARTS.get(key);
  const type=object?.httpMetadata?.contentType;
  if(!object||!["image/jpeg","image/png","image/webp"].includes(type))return json({error:"not_found"},404);
  return new Response(request.method==="HEAD"?null:object.body,{headers:{"Content-Type":type,"Content-Length":String(object.size),"Cache-Control":"no-store","Cross-Origin-Resource-Policy":"cross-origin","X-Content-Type-Options":"nosniff","ETag":object.httpEtag}});
 }
 if(request.method!=="PUT")return json({error:"method_not_allowed"},405);
 if(origin&&!ALLOWED.has(origin))return json({error:"origin_not_allowed"},403);
 if(!await isAdmin(request))return json({error:"admin_only"},403);
 const type=(request.headers.get("Content-Type")||"").split(";")[0].toLowerCase();
 if(!["image/jpeg","image/png","image/webp"].includes(type))return json({error:"invalid_type"},415);
 if(Number(request.headers.get("Content-Length")||0)>LIMIT)return json({error:"too_large"},413);
 const reader=request.body?.getReader();if(!reader)return json({error:"empty"},400);
 const chunks=[];let size=0;
 for(;;){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>LIMIT){await reader.cancel();return json({error:"too_large"},413);}chunks.push(x.value);}
 if(size<32)return json({error:"invalid_image"},400);
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const str=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
 const valid=type==="image/jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:type==="image/png"?[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)&&str(12,16)==="IHDR":str(0,4)==="RIFF"&&str(8,12)==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(str(12,16));
 if(!valid)return json({error:"invalid_image"},400);
 await env.ARTS.put(key,bytes,{httpMetadata:{contentType:type,cacheControl:"no-store"}});
 const info=await env.ARTS.head(key);
 if(!info||info.size!==size)return json({error:"storage_verification_failed"},503);
 return json({ok:true,bytes:size,etag:info.httpEtag});
}};
