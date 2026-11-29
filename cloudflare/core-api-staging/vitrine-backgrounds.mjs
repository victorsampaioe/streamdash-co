// Native staging backgrounds. Preserve production objects; staging edits use a separate prefix.
import {handleAccessRead} from "./access-read.mjs";
const keys={"spotlight-blue":"spotlight-lab/v1/blue","spotlight-red":"spotlight-lab/v1/red","spotlight-black":"spotlight-lab/v1/black","spotlight-purple":"spotlight-lab/v1/purple","basketball":"basketball/arena/original-v2","ufc":"ufc/octagon/original-v2","football-arena":"football/arena-gold/original-v2"};
const types=["image/jpeg","image/png","image/webp"];
const limit=15*1024*1024;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(body,status=200)=>Response.json(body,{status,headers});
export async function handleVitrineBackground(request,env,url){
 const m=/^\/cf-api\/v1\/vitrine\/background\/(basketball|ufc|football-arena|spotlight-blue|spotlight-red|spotlight-black|spotlight-purple)$/.exec(url.pathname);
 if(!m)return json({error:"not_found"},404);
 if(!["GET","PUT"].includes(request.method))return json({error:"method_not_allowed"},405);
 if(url.search&&!(request.method==="GET"&&url.search==="?image=1"))return json({error:"invalid_query"},400);
 const sessionHeaders={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:sessionHeaders}));
 if(!auth.ok)return json({error:"unauthorized"},auth.status===401?401:503);
 const session=await auth.json();
 if(!session?.user?.id||!Array.isArray(session.roles))return json({error:"unauthorized"},401);
 const admin=session.roles.includes("admin");
 const access=await handleAccessRead(env.MIGRATION_DB,session.user.id,Date.now(),"premium");
 if(access.status!==200)return json({error:"access_unavailable"},access.status);
 const entitlement=access.body;
 if(!["admin","subscription_active","reseller_credits"].includes(entitlement.state))return json({error:"subscription_required"},403);
 if(entitlement.state==="admin"&&!admin)return json({error:"role_mismatch"},403);
 if(entitlement.state==="reseller_credits"&&!session.roles.some(r=>["reseller","sub_reseller","admin"].includes(r)))return json({error:"subscription_required"},403);
 if(m[1].startsWith("spotlight-")&&request.method!=="GET")return json({error:"method_not_allowed"},405);
 const bucket=env.VITRINE_ASSETS;if(!bucket)return json({error:"storage_unavailable"},503);
 const original=keys[m[1]],stage="migration-staging/v1/"+original;
 if(request.method==="GET"){
  const image=url.search==="?image=1";
  const read=k=>image?bucket.get(k):bucket.head(k);
  const object=await read(stage)??await read(original);
  if(!image)return json({available:!!object,isAdmin:admin,bytes:object?.size??0,updatedAt:object?.uploaded?.toISOString()??null});
  if(!object)return json({error:"not_found"},404);
  const type=object.httpMetadata?.contentType;
  if(!types.includes(type)||object.size>limit||object.size<32)return json({error:"invalid_image"},503);
  return new Response(object.body,{headers:{...headers,"Content-Type":type,"Content-Length":String(object.size)}});
 }
 if(!admin||entitlement.state!=="admin")return json({error:"admin_only"},403);
 if(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return json({error:"forbidden"},403);
 const csrf=await env.CORE.fetch(new Request(new URL("/auth/csrf",url.origin),{headers:sessionHeaders}));
 if(!csrf.ok)return json({error:"csrf_unavailable"},403);
 const expected=(await csrf.json()).csrf,provided=request.headers.get("x-csrf-token")||"";
 if(typeof expected!=="string"||!/^[a-f0-9]{64}$/.test(expected)||provided!==expected)return json({error:"csrf_invalid"},403);
 const type=(request.headers.get("content-type")||"").toLowerCase().split(";")[0].trim();
 if(!types.includes(type))return json({error:"invalid_type"},415);
 if(Number(request.headers.get("content-length")||0)>limit)return json({error:"too_large"},413);
 const reader=request.body?.getReader();if(!reader)return json({error:"empty"},400);
 const chunks=[];let size=0;
 for(;;){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>limit){await reader.cancel();return json({error:"too_large"},413);}chunks.push(x.value);}
 if(size<32)return json({error:"invalid_image"},400);
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const str=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
 const valid=type==="image/jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:type==="image/png"?[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)&&str(12,16)==="IHDR":str(0,4)==="RIFF"&&str(8,12)==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(str(12,16));
 if(!valid)return json({error:"invalid_image"},400);
 await bucket.put(stage,bytes,{httpMetadata:{contentType:type}});
 const info=await bucket.head(stage);
 if(!info||info.size!==size)return json({error:"storage_verification_failed"},503);
 return json({ok:true,bytes:size,type});
}
