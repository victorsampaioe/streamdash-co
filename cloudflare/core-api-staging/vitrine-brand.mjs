import {handleAccessRead} from "./access-read.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const limit=3*1024*1024;
const types=["image/png","image/jpeg","image/webp"];
const validLogo=value=>{
 if(value==="/favicon.ico")return true;
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&value.length<=1500;}catch{return false;}
};
export async function handleVitrineBrand(request,env,url){
 const image=url.pathname==="/cf-api/v1/vitrine/brand/logo";
 if(!image&&url.pathname!=="/cf-api/v1/vitrine/brand")return reply({error:"not_found"},404);
 if(image?!(["GET","PUT"].includes(request.method)):request.method!=="GET")return reply({error:"method_not_allowed"},405);
 if(url.search&&!(image&&request.method==="GET"&&/^\?v=\d{13}$/.test(url.search)))return reply({error:"invalid_query"},400);
 const authHeaders={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:authHeaders}));
 if(!auth.ok)return reply({error:"unauthorized"},auth.status===401?401:503);
 const session=await auth.json(),owner=session?.user?.id;
 if(typeof owner!=="string"||!UUID.test(owner))return reply({error:"unauthorized"},401);
 const db=env.MIGRATION_DB;if(!db)return reply({error:"storage_unavailable"},503);
 const access=await handleAccessRead(db,owner,Date.now(),"premium");
 if(access.status!==200)return reply({error:"access_unavailable"},access.status);
 if(!["admin","subscription_active","reseller_credits"].includes(access.body.state))return reply({error:"subscription_required"},403);
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return reply({error:"pilot_closed"},503);
 const snapshot=await db.prepare("SELECT status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module='auto_shadow_vitrine_brands'").first();
 if(snapshot?.status!=="metadata_synced"||!Number.isSafeInteger(snapshot.source_count)||snapshot.source_count!==snapshot.edge_count)return reply({error:"brand_snapshot_unavailable"},503);
 const checked=Date.parse(String(snapshot.last_checked_at).replace(" ","T")+(String(snapshot.last_checked_at).includes("T")?"":"Z"));
 if(!Number.isFinite(checked)||checked<Date.now()-30*60000||checked>Date.now()+60000)return reply({error:"brand_snapshot_stale"},503);
 const brand=await db.prepare("SELECT owner_id,name,logo_url,whatsapp,color FROM migration_vitrine_brands_stage b WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='vitrine_brands' AND t.source_id=b.owner_id)").bind(owner).first();
 if(!brand||brand.owner_id!==owner||!validLogo(brand.logo_url)||typeof brand.name!=="string"||typeof brand.whatsapp!=="string"||!/^#[a-f0-9]{6}$/i.test(brand.color))return reply({error:"brand_unavailable"},503);
 const pilot=await db.prepare("SELECT object_key,content_type,bytes,updated_at_ms FROM migration_vitrine_brand_logo_pilot WHERE owner_id=?").bind(owner).first();
 const prefix="migration-staging/v1/brand-logos/"+owner+"/";
 if(pilot&&(!pilot.object_key.startsWith(prefix)||!types.includes(pilot.content_type)||pilot.bytes<32||pilot.bytes>limit||!Number.isSafeInteger(pilot.updated_at_ms)))return reply({error:"invalid_logo_metadata"},503);
 const path=v=>"/cf-api/v1/vitrine/brand/logo?v="+v;
 if(!image){
  const edit=await db.prepare("SELECT owner_id,name,logo_url,whatsapp,color,updated_at_ms FROM migration_vitrine_brand_pilot WHERE owner_id=?").bind(owner).first();
  if(edit&&(edit.owner_id!==owner||typeof edit.name!=="string"||typeof edit.whatsapp!=="string"||!/^#[a-f0-9]{6}$/i.test(edit.color)||!Number.isSafeInteger(edit.updated_at_ms)||!validLogo(edit.logo_url)&&!(pilot&&edit.logo_url===path(pilot.updated_at_ms))))return reply({error:"invalid_brand_edit"},503);
  const chosen=edit?{owner_id:owner,name:edit.name,logo_url:edit.logo_url,whatsapp:edit.whatsapp,color:edit.color}:brand;
  return reply({currentOwner:owner,brands:[{...chosen,logo_url:pilot&&(!edit||pilot.updated_at_ms>=edit.updated_at_ms)?path(pilot.updated_at_ms):chosen.logo_url}]});
 }
 const bucket=env.VITRINE_ASSETS;if(!bucket)return reply({error:"storage_unavailable"},503);
 if(request.method==="GET"){
  if(!pilot)return reply({error:"not_found"},404);
  const o=await bucket.get(pilot.object_key);
  if(!o||o.size!==pilot.bytes||o.httpMetadata?.contentType!==pilot.content_type)return reply({error:"logo_unavailable"},503);
  return new Response(o.body,{headers:{...headers,"Content-Type":pilot.content_type,"Content-Length":String(o.size)}});
 }
 if(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return reply({error:"forbidden"},403);
 const csrf=await env.CORE.fetch(new Request(new URL("/auth/csrf",url.origin),{headers:authHeaders}));
 if(!csrf.ok)return reply({error:"csrf_unavailable"},403);
 const expected=(await csrf.json()).csrf;
 if(typeof expected!=="string"||!/^[a-f0-9]{64}$/.test(expected)||request.headers.get("x-csrf-token")!==expected)return reply({error:"csrf_invalid"},403);
 const type=(request.headers.get("content-type")||"").toLowerCase().split(";")[0].trim();
 if(!types.includes(type))return reply({error:"invalid_type"},415);
 if(Number(request.headers.get("content-length")||0)>limit)return reply({error:"too_large"},413);
 const reader=request.body?.getReader();if(!reader)return reply({error:"empty"},400);
 const chunks=[];let size=0;
 for(;;){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>limit){await reader.cancel();return reply({error:"too_large"},413);}chunks.push(x.value);}
 if(size<32)return reply({error:"invalid_image"},400);
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const str=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
 const valid=type==="image/jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:type==="image/png"?[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)&&str(12,16)==="IHDR":str(0,4)==="RIFF"&&str(8,12)==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(str(12,16));
 if(!valid)return reply({error:"invalid_image"},400);
 const key=prefix+crypto.randomUUID(),now=Date.now();
 await bucket.put(key,bytes,{httpMetadata:{contentType:type}});
 const info=await bucket.head(key);
 if(!info||info.size!==size||info.httpMetadata?.contentType!==type)return reply({error:"storage_verification_failed"},503);
 const write=await db.prepare("INSERT INTO migration_vitrine_brand_logo_pilot(owner_id,object_key,content_type,bytes,updated_at_ms) VALUES(?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET object_key=excluded.object_key,content_type=excluded.content_type,bytes=excluded.bytes,updated_at_ms=excluded.updated_at_ms WHERE excluded.updated_at_ms>=migration_vitrine_brand_logo_pilot.updated_at_ms").bind(owner,key,type,size,now).run();
 if(!write.success||write.meta?.changes!==1)return reply({error:"logo_conflict"},409);
 return reply({ok:true,bytes:size,logo_url:path(now)});
}
