import {handleAccessRead} from "./access-read.mjs";
import {generateVitrineScene,validateVitrinePrompt} from "./vitrine-scene.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const H={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const reply=(body,status=200)=>Response.json(body,{status,headers:H});
const limit=12*1024*1024;
const validId=v=>typeof v==="string"&&UUID.test(v);
const dayFortaleza=now=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
const text=(v,max)=>typeof v==="string"&&v.length<=max;
const allowedFormat=v=>["feed","story","landscape"].includes(v);
const allowedMedia=v=>["movie","tv"].includes(v);
function validLogo(v){
 if(v==="/favicon.ico"||v===""||/^\/cf-api\/v1\/vitrine\/brand\/logo\?v=\d{13}$/.test(v))return true;
 try{const u=new URL(v);return v.length<=1500&&u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
}
export function validateArtwork(meta){
 if(!meta||!validId(meta.recordId)||!allowedFormat(meta.format)||!allowedMedia(meta.mediaType)||!["four","featured","series","grid"].includes(meta.template)||!text(meta.title,250)||!meta.title.trim()||!text(meta.caption,2500)||!Array.isArray(meta.items)||meta.items.length>6||meta.items.some(x=>!Number.isSafeInteger(x?.tmdb_id)||x.tmdb_id<=0||!allowedMedia(x.media_type)||!text(x.title,250)))throw Error("art_invalid");
 return {recordId:meta.recordId,title:meta.title,format:meta.format,mediaType:meta.mediaType,template:meta.template,caption:meta.caption,items:meta.items.map(({tmdb_id,media_type,title})=>({tmdb_id,media_type,title}))};
}
async function bytes(request,max){
 if(Number(request.headers.get("content-length")||0)>max)throw Error("body_too_large");
 const reader=request.body?.getReader();if(!reader)throw Error("body_empty");
 let n=0;const chunks=[];
 for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>max){await reader.cancel();throw Error("body_too_large");}chunks.push(x.value);}
 const out=new Uint8Array(n);let o=0;for(const x of chunks){out.set(x,o);o+=x.byteLength;}return out;
}
const sha=async data=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",data))].map(x=>x.toString(16).padStart(2,"0")).join("");
async function fresh(db,module){
 const row=await db.prepare("SELECT status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module=?").bind("auto_shadow_"+module).first();
 const raw=String(row?.last_checked_at||""),t=Date.parse(raw.includes("T")?raw:raw.replace(" ","T")+"Z");
 return row?.status==="metadata_synced"&&Number.isSafeInteger(row.source_count)&&row.source_count===row.edge_count&&Number.isFinite(t)&&t>=Date.now()-30*60000&&t<=Date.now()+60000;
}
async function sourceQuota(db,owner,day){
 if(!await fresh(db,"vitrine_quota"))throw Error("quota_unavailable");
 const row=await db.prepare("SELECT used_count FROM migration_vitrine_quota_stage q WHERE owner_id=? AND quota_day=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='vitrine_quota' AND t.source_id=q.quota_id)").bind(owner,day).first();
 const n=row?.used_count??0;if(!Number.isInteger(n)||n<0||n>5)throw Error("quota_invalid");return n;
}
export async function claimPilotQuota(db,owner,day,baseline){
 if(!validId(owner)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isInteger(baseline)||baseline<0||baseline>5)throw Error("quota_invalid");
 if(baseline===5)return {allowed:false,used:5,remaining:0};
 const r=await db.prepare("INSERT INTO migration_vitrine_quota_pilot(owner_id,quota_day,used_count) VALUES(?,?,1) ON CONFLICT(owner_id,quota_day) DO UPDATE SET used_count=used_count+1 WHERE migration_vitrine_quota_pilot.used_count+?<5 RETURNING used_count").bind(owner,day,baseline).first();
 if(!r)return {allowed:false,used:5,remaining:0};
 const used=baseline+r.used_count;return {allowed:true,used,remaining:5-used};
}
export async function handleVitrineStudio(request,env,url){
 const m=/^\/cf-api\/v1\/vitrine\/studio\/(history|quota|generate|brand|art|download)$/.exec(url.pathname);
 if(!m)return reply({error:"not_found"},404);
 const action=m[1],method=action==="generate"||action==="brand"?"POST":action==="art"?"PUT":"GET";
 if(request.method!==method)return reply({error:"method_not_allowed"},405);
 if(url.search&&action!=="download")return reply({error:"invalid_query"},400);
 const authHeaders={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:authHeaders}));
 if(!auth.ok)return reply({error:"unauthorized"},auth.status===401?401:503);
 const s=await auth.json(),owner=s?.user?.id;if(!validId(owner))return reply({error:"unauthorized"},401);
 const db=env.MIGRATION_DB;if(!db)return reply({error:"unavailable"},503);
 const access=await handleAccessRead(db,owner,Date.now(),"premium");
 if(access.status!==200)return reply({error:"access_unavailable"},access.status);
 if(!["admin","subscription_active","reseller_credits"].includes(access.body.state))return reply({error:"subscription_required"},403);
 const admin=access.body.state==="admin"&&s.roles?.includes("admin");
 if(access.body.state==="admin"&&!admin)return reply({error:"admin_unverified"},403);
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return reply({error:"pilot_closed"},503);
 const day=dayFortaleza(new Date()),bucket=env.VITRINE_ASSETS;
 if(action==="history"){
  if(!await fresh(db,"vitrine_history"))return reply({error:"history_unavailable"},503);
  const result=await db.prepare("SELECT h.id,h.title,h.format,h.created_at,CASE WHEN b.id IS NOT NULL THEN h.id ELSE NULL END AS storage_path,CASE WHEN h.storage_path IS NOT NULL AND b.id IS NULL THEN 1 ELSE 0 END AS legacy_pending FROM migration_vitrine_history_stage h LEFT JOIN migration_vitrine_history_blobs b ON b.id=h.id AND b.owner_id=h.owner_id WHERE h.owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='vitrine_history' AND t.source_id=h.id) UNION ALL SELECT id,title,format,created_at,id,0 FROM migration_vitrine_history_pilot WHERE owner_id=? ORDER BY created_at DESC LIMIT 30").bind(owner,owner).all();
  if(!result.success)return reply({error:"history_unavailable"},503);return reply({ok:true,rows:result.results});
 }
 if(action==="quota"){
  if(admin)return reply({ok:true,used:0,unlimited:true});
  const baseline=await sourceQuota(db,owner,day),p=await db.prepare("SELECT used_count FROM migration_vitrine_quota_pilot WHERE owner_id=? AND quota_day=?").bind(owner,day).first();
  return reply({ok:true,used:Math.min(5,baseline+(p?.used_count??0)),unlimited:false});
 }
 if(action==="download"){
  const id=url.searchParams.get("id");
  if(url.searchParams.size!==1||!validId(id))return reply({error:"invalid_id"},400);
  const r=await db.prepare("SELECT object_key,bytes,sha256 FROM migration_vitrine_history_pilot WHERE id=? AND owner_id=? UNION ALL SELECT b.object_key,b.bytes,b.sha256 FROM migration_vitrine_history_blobs b JOIN migration_vitrine_history_stage h ON h.id=b.id AND h.owner_id=b.owner_id WHERE b.id=? AND b.owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='vitrine_history' AND t.source_id=h.id) LIMIT 1").bind(id,owner,id,owner).first();
  if(!r||!r.object_key.startsWith("migration-staging/v1/promo-arts/"+owner+"/"))return reply({error:"not_found"},404);
  const o=await bucket?.get(r.object_key);
  if(!o||o.size!==r.bytes||o.size>limit||o.httpMetadata?.contentType!=="image/png")return reply({error:"image_unavailable"},503);
  const data=await o.arrayBuffer();if(await sha(data)!==r.sha256)return reply({error:"image_corrupt"},503);
  return new Response(data,{headers:{...H,"Content-Type":"image/png"}});
 }
 if(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return reply({error:"forbidden"},403);
 const csrf=await env.CORE.fetch(new Request(new URL("/auth/csrf",url.origin),{headers:authHeaders}));
 const expected=csrf.ok?(await csrf.json()).csrf:null;
 if(typeof expected!=="string"||!/^[a-f0-9]{64}$/.test(expected)||request.headers.get("x-csrf-token")!==expected)return reply({error:"csrf_invalid"},403);
 try{
  if(action==="generate"){
   if(!env.AI)return reply({error:"IA indisponível."},503);
   // Staging inference is explicitly opt-in; never spend or modify production quota.
   if(env.MIGRATION_VITRINE_AI_PILOT!=="true"||(!admin&&!String(env.MIGRATION_VITRINE_AI_TEST_OWNERS||"").split(",").includes(owner)))return reply({error:"Geração nativa ainda em homologação."},503);
   const data=validateVitrinePrompt(JSON.parse(new TextDecoder().decode(await bytes(request,6000))));
   const quota=admin?{allowed:true,used:0,remaining:null}:await claimPilotQuota(db,owner,day,await sourceQuota(db,owner,day));
   if(!quota.allowed)return reply({error:"Você já utilizou as 5 artes de hoje.",remaining:0},429);
   const result=await generateVitrineScene(data,env,quota);
   return reply(result.body,result.status);
  }
  if(action==="brand"){
   const b=JSON.parse(new TextDecoder().decode(await bytes(request,8192)));
   if(!text(b.brand_name,100)||!b.brand_name.trim()||!text(b.logo_url,1500)||!validLogo(b.logo_url)||!text(b.whatsapp,80)||!/^#[a-f0-9]{6}$/i.test(b.primary_color||""))return reply({error:"Identidade inválida."},400);
   if(b.logo_url.startsWith("/cf-api/")){
    const logo=await db.prepare("SELECT updated_at_ms FROM migration_vitrine_brand_logo_pilot WHERE owner_id=?").bind(owner).first();
    if(b.logo_url!=="/cf-api/v1/vitrine/brand/logo?v="+logo?.updated_at_ms)return reply({error:"Logo não pertence à conta."},400);
   }
   const result=await db.prepare("INSERT INTO migration_vitrine_brand_pilot(owner_id,name,logo_url,whatsapp,color,updated_at_ms) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET name=excluded.name,logo_url=excluded.logo_url,whatsapp=excluded.whatsapp,color=excluded.color,updated_at_ms=excluded.updated_at_ms").bind(owner,admin?"Stream Monitor":b.brand_name.trim(),b.logo_url||"/favicon.ico",admin?"":b.whatsapp,admin?"#2563eb":b.primary_color,Date.now()).run();
   if(!result.success)return reply({error:"brand_save_failed"},503);
   return reply({ok:true});
  }
  if(!bucket)return reply({error:"storage_unavailable"},503);
  const ct=request.headers.get("content-type")||"";
  if(!ct.startsWith("multipart/form-data;"))return reply({error:"invalid_content_type"},415);
  const form=await new Response(await bytes(request,limit+16384),{headers:{"Content-Type":ct}}).formData();
  const meta=validateArtwork(JSON.parse(String(form.get("meta")||""))),image=form.get("image");
  if(!(image instanceof Blob)||image.size<32||image.size>limit||image.type!=="image/png")return reply({error:"invalid_image"},400);
  const data=new Uint8Array(await image.arrayBuffer());
  if(![137,80,78,71,13,10,26,10].every((x,i)=>data[i]===x)||String.fromCharCode(...data.subarray(12,16))!=="IHDR")return reply({error:"invalid_image"},400);
  const hash=await sha(data),key="migration-staging/v1/promo-arts/"+owner+"/"+meta.recordId+"/"+hash+".png";
  const existing=await db.prepare("SELECT owner_id,sha256,bytes,object_key FROM migration_vitrine_history_pilot WHERE id=?").bind(meta.recordId).first();
  if(existing&&(existing.owner_id!==owner||existing.sha256!==hash||existing.bytes!==data.length||existing.object_key!==key))return reply({error:"art_conflict"},409);
  const old=await bucket.head(key);
  if(!old)await bucket.put(key,data,{httpMetadata:{contentType:"image/png"}});
  const head=await bucket.head(key);if(!head||head.size!==data.length||head.httpMetadata?.contentType!=="image/png")return reply({error:"storage_verification_failed"},503);
  const r=await db.prepare("INSERT INTO migration_vitrine_history_pilot(id,owner_id,title,format,media_type,template,items_json,caption,object_key,bytes,sha256,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(meta.recordId,owner,meta.title,meta.format,meta.mediaType,meta.template,JSON.stringify(meta.items),meta.caption,key,data.length,hash,new Date().toISOString()).run();
  if(!r.success)return reply({error:"history_save_failed"},503);
  const verify=await db.prepare("SELECT owner_id,object_key,sha256 FROM migration_vitrine_history_pilot WHERE id=?").bind(meta.recordId).first();
  if(verify?.owner_id!==owner||verify.object_key!==key||verify.sha256!==hash)return reply({error:"art_conflict"},409);
  return reply({ok:true,id:meta.recordId,bytes:data.length});
 }catch(e){return reply({error:e?.message==="body_too_large"?"Arquivo muito grande.":"Não foi possível concluir a operação."},e?.message==="body_too_large"?413:e?.message==="art_invalid"||e?.message==="invalid_prompt"?400:503);}
}
