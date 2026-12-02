const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVATE={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{...PRIVATE,...headers}});
const fail=(status,error)=>json({error},status);
const clean=(value,max)=>typeof value==="string"?value.trim().slice(0,max):"";
const formats=new Set(["feed","story","landscape"]);
const templates=new Set(["four","featured","series","grid"]);
const types=new Set(["movie","tv"]);

export function vitrineQuotaDay(now=new Date()){
 return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}

async function core(request,env,path,mutation=false){
 if(!env.CORE)return null;
 const headers=new Headers({Accept:"application/json",cookie:request.headers.get("cookie")||""});
 if(mutation)headers.set("x-csrf-token",request.headers.get("x-csrf-token")||"");
 const response=await env.CORE.fetch(new Request(new URL(path,"https://staging.streammonitor.site"),{method:mutation?"POST":"GET",headers}));
 if(!response.ok)return null;
 return response.json().catch(()=>null);
}

/** Session, CSRF and paid access are all verified by the existing private CORE. */
export async function nativeVitrineAccess(request,env,mutation=false){
 const session=await core(request,env,mutation?"/auth/authorize":"/auth/me",mutation);
 const userId=session?.user?.id;
 if(typeof userId!=="string"||!UUID.test(userId)||!Array.isArray(session.roles))return {error:fail(401,"authentication_required")};
 const access=await core(request,env,"/v1/account/access");
 if(!access||access.ok!==true||access.mode!=="STAGING_READ_ONLY"||access.authoritative!==false||!["admin","reseller_credits","subscription_active"].includes(access.state))
  return {error:fail(403,"premium_access_required")};
 return {userId,isAdmin:session.roles.includes("admin")};
}

/** Atomic per-tenant claim. Administrators never insert or consume quota rows. */
export async function claimNativeVitrineQuota(db,ownerId,isAdmin,day=vitrineQuotaDay()){
 if(isAdmin)return {allowed:true,used:0,remaining:null,limit:null,unlimited:true};
 if(!db)return {error:"quota_unavailable"};
 const row=await db.prepare("INSERT INTO vitrine_ai_daily_quota(owner_id,quota_day,used_count) VALUES(?,?,1) ON CONFLICT(owner_id,quota_day) DO UPDATE SET used_count=used_count+1 WHERE vitrine_ai_daily_quota.used_count<5 RETURNING used_count").bind(ownerId,day).first();
 if(!row)return {allowed:false,used:5,remaining:0,limit:5,unlimited:false};
 const used=Number(row.used_count);
 if(!Number.isSafeInteger(used)||used<1||used>5)return {error:"quota_inconsistent"};
 return {allowed:true,used,remaining:5-used,limit:5,unlimited:false};
}

async function readNativeQuota(db,ownerId,day=vitrineQuotaDay()){
 const row=await db.prepare("SELECT used_count FROM vitrine_ai_daily_quota WHERE owner_id=? AND quota_day=?").bind(ownerId,day).first();
 const used=Number(row?.used_count??0);
 if(!Number.isSafeInteger(used)||used<0||used>5)throw Error("quota_inconsistent");
 return used;
}

function validHttps(value){
 if(value===null)return true;
 if(typeof value!=="string"||value.length>2048)return false;
 try{const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password;}catch{return false;}
}
function digits(value){return typeof value==="string"?value.replace(/\D/g,"").slice(0,13):null;}
function hashText(value){return crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)).then(b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join(""));}
async function png(file){
 if(!file||typeof file.arrayBuffer!=="function"||file.type!=="image/png"||file.size<8||file.size>12*1024*1024)return null;
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
 return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)?file:null;
}
async function imageFile(file){
 if(!file||typeof file.arrayBuffer!=="function"||file.size<32||file.size>3*1024*1024)return null;
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const valid=file.type==="image/png"?[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v):
  file.type==="image/jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
  file.type==="image/webp"?String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP":false;
 return valid?file:null;
}
function ownLogoUrl(request,hash){return new URL("/cf-api/v1/vitrine/brand-logo/"+hash+"?v="+Date.now(),request.url).toString();}

async function tmdb(env,path,params={}){
 if(typeof env.TMDB_API_KEY!=="string"||!env.TMDB_API_KEY)throw Error("tmdb_unavailable");
 const url=new URL("https://api.themoviedb.org/3"+path);url.searchParams.set("api_key",env.TMDB_API_KEY);url.searchParams.set("language","pt-BR");
 for(const [key,value] of Object.entries(params))url.searchParams.set(key,String(value));
 const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error("tmdb_request_failed");
 return response.json();
}
function tmdbCard(raw,media){
 if(!raw||!Number.isSafeInteger(raw.id)||raw.id<=0||typeof raw.poster_path!=="string"||!raw.poster_path.startsWith("/"))return null;
 return {tmdb_id:raw.id,media_type:media,title:String(raw.title||raw.name||"").slice(0,150),poster_path:raw.poster_path,release_date:typeof(raw.release_date||raw.first_air_date)==="string"?(raw.release_date||raw.first_air_date):null,overview:typeof raw.overview==="string"?raw.overview.slice(0,3000):""};
}
async function catalog(request,env,detail=false){
 if(Number(request.headers.get("content-length")||0)>6000)return fail(413,"payload_too_large");
 const body=await request.json().catch(()=>null);if(!body||typeof body!=="object")return fail(400,"invalid_catalog_request");
 if(detail){
  const media=body.media,id=Number(body.id);if(!types.has(media)||!Number.isSafeInteger(id)||id<=0)return fail(400,"invalid_catalog_request");
  const raw=await tmdb(env,"/"+media+"/"+id);
  return json({detail:{tmdb_id:id,media_type:media,title:String(raw.title||raw.name||"").slice(0,150),poster_path:typeof raw.poster_path==="string"?raw.poster_path:null,release_date:typeof(raw.release_date||raw.first_air_date)==="string"?(raw.release_date||raw.first_air_date):null,overview:typeof raw.overview==="string"?raw.overview.slice(0,5000):"",genres:Array.isArray(raw.genres)?raw.genres.map(x=>String(x?.name||"").slice(0,80)).filter(Boolean).slice(0,12):[]}});
 }
 const feed=body.feed==="tv_recent"?"tv_recent":body.feed==="movie_recent"?"movie_recent":null,query=clean(body.query,120);
 if(!feed)return fail(400,"invalid_catalog_request");const media=feed==="tv_recent"?"tv":"movie";
 const raw=query?await tmdb(env,"/search/multi",{query,include_adult:"false",page:1}):await tmdb(env,media==="tv"?"/tv/on_the_air":"/movie/now_playing",{region:"BR",page:1});
 const items=(Array.isArray(raw.results)?raw.results:[]).filter(x=>x?.media_type===media||!query).map(x=>tmdbCard(x,media)).filter(Boolean).slice(0,24);
 return json({items});
}

async function saveBrand(request,env,access){
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=="object"||Array.isArray(body))return fail(400,"invalid_brand");
 const partial=Object.keys(body).every(k=>["logo_url"].includes(k));
 const now=new Date().toISOString();
 if(partial){
  if(!validHttps(body.logo_url??null))return fail(400,"invalid_logo_url");
  const result=await env.MIGRATION_DB.prepare("INSERT INTO vitrine_brand_settings(owner_id,brand_name,logo_url,whatsapp,primary_color,updated_at) VALUES(?,'Minha Revenda',?,NULL,'#2563eb',?) ON CONFLICT(owner_id) DO UPDATE SET logo_url=excluded.logo_url,updated_at=excluded.updated_at").bind(access.userId,body.logo_url??null,now).run();
  return result.success?json({ok:true}):fail(503,"brand_save_failed");
 }
 const name=clean(body.brand_name,100),color=clean(body.primary_color,7),logo=body.logo_url??null,whatsapp=body.whatsapp===null?null:digits(body.whatsapp);
 if(!name||!/^#[0-9a-f]{6}$/i.test(color)||!validHttps(logo)||(whatsapp!==null&&whatsapp.length>0&&whatsapp.length<10))return fail(400,"invalid_brand");
 const result=await env.MIGRATION_DB.prepare("INSERT INTO vitrine_brand_settings(owner_id,brand_name,logo_url,whatsapp,primary_color,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET brand_name=excluded.brand_name,logo_url=excluded.logo_url,whatsapp=excluded.whatsapp,primary_color=excluded.primary_color,updated_at=excluded.updated_at").bind(access.userId,name,logo,whatsapp||null,color,now).run();
 return result.success?json({ok:true}):fail(503,"brand_save_failed");
}

async function uploadLogo(request,env,access){
 if(Number(request.headers.get("content-length")||0)>4*1024*1024)return fail(413,"logo_too_large");
 const form=await request.formData().catch(()=>null),file=await imageFile(form?.get("image"));
 if(!file)return fail(400,"invalid_logo");
 const hash=await hashText("streammonitor-native-brand-logo-v1:"+access.userId),key="vitrine-brand-logos/v1/"+hash;
 await env.VITRINE_ASSETS.put(key,file.stream(),{httpMetadata:{contentType:file.type,cacheControl:"public, max-age=31536000, immutable"}});
 const logo=ownLogoUrl(request,hash),now=new Date().toISOString();
 const saved=await env.MIGRATION_DB.prepare("INSERT INTO vitrine_brand_settings(owner_id,brand_name,logo_url,whatsapp,primary_color,updated_at) VALUES(?,'Minha Revenda',?,NULL,'#2563eb',?) ON CONFLICT(owner_id) DO UPDATE SET logo_url=excluded.logo_url,updated_at=excluded.updated_at").bind(access.userId,logo,now).run();
 if(!saved.success)return fail(503,"brand_save_failed");
 return json({ok:true,logo_url:logo,bytes:file.size});
}

async function saveGeneration(request,env,access){
 if(Number(request.headers.get("content-length")||0)>13*1024*1024)return fail(413,"artwork_too_large");
 const form=await request.formData().catch(()=>null);
 if(!form)return fail(400,"invalid_artwork");
 const id=clean(form.get("id"),36),mediaType=clean(form.get("mediaType"),10),template=clean(form.get("template"),20),format=clean(form.get("format"),20),title=clean(form.get("title"),140),caption=clean(form.get("caption"),1000),file=await png(form.get("image"));
 let items;try{items=JSON.parse(clean(form.get("items"),6000));}catch{return fail(400,"invalid_artwork_items");}
 if(!UUID.test(id)||!types.has(mediaType)||!templates.has(template)||!formats.has(format)||!title||!file||!Array.isArray(items)||items.length>6||items.some(x=>!x||!Number.isSafeInteger(x.tmdb_id)||x.tmdb_id<=0||!types.has(x.media_type)||typeof x.title!=="string"||x.title.length>150))return fail(400,"invalid_artwork");
 const key="vitrine-generations/v1/"+access.userId+"/"+id+".png";
 // The deterministic tenant-owned key makes an uncertain retry safe without overwriting another account.
 await env.VITRINE_ASSETS.put(key,file.stream(),{httpMetadata:{contentType:"image/png",cacheControl:"private, max-age=0"}});
 const inserted=await env.MIGRATION_DB.prepare("INSERT INTO vitrine_generations(id,owner_id,media_type,template,format,title,items_json,caption,storage_key,bytes,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(id,access.userId,mediaType,template,format,title,JSON.stringify(items),caption,key,file.size,new Date().toISOString()).run();
 if(!inserted.success)return fail(503,"generation_save_failed");
 if(inserted.meta?.changes===0){const existing=await env.MIGRATION_DB.prepare("SELECT owner_id,storage_key FROM vitrine_generations WHERE id=?").bind(id).first();if(!existing||existing.owner_id!==access.userId||existing.storage_key!==key)return fail(409,"generation_id_conflict");}
 return json({ok:true,id});
}

export async function handleNativeVitrine(request,env,url){
 const publicLogo=/^\/native\/brand-logo\/([a-f0-9]{64})$/.exec(url.pathname);
 if(publicLogo&&request.method==="GET"){
  if(!env.VITRINE_ASSETS)return fail(503,"assets_unavailable");
  const object=await env.VITRINE_ASSETS.get("vitrine-brand-logos/v1/"+publicLogo[1]);
  if(!object)return fail(404,"not_found");
  return new Response(object.body,{headers:{"Content-Type":object.httpMetadata?.contentType||"image/png","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff"}});
 }
 const fileMatch=/^\/native\/generations\/([0-9a-f-]{36})\/file$/.exec(url.pathname);
 const mutation=request.method==="POST";
 const access=await nativeVitrineAccess(request,env,mutation);
 if(access.error)return access.error;
 if(url.pathname==="/native/catalog"&&mutation)return catalog(request,env,false);
 if(url.pathname==="/native/catalog/detail"&&mutation)return catalog(request,env,true);
 if(!env.MIGRATION_DB||!env.VITRINE_ASSETS)return fail(503,"vitrine_storage_unavailable");
 if(url.pathname==="/native/identity"&&request.method==="GET"){
  const brand=await env.MIGRATION_DB.prepare("SELECT brand_name,logo_url,whatsapp,primary_color FROM vitrine_brand_settings WHERE owner_id=?").bind(access.userId).first();
  return json({ownerId:access.userId,isAdmin:access.isAdmin,brand:{brand_name:brand?.brand_name||"Minha Revenda",logo_url:brand?.logo_url||"",whatsapp:brand?.whatsapp||"",primary_color:brand?.primary_color||"#2563eb"}});
 }
 if(url.pathname==="/native/generations"&&request.method==="GET"){
  const rows=await env.MIGRATION_DB.prepare("SELECT id,title,format,created_at FROM vitrine_generations WHERE owner_id=? ORDER BY created_at DESC LIMIT 30").bind(access.userId).all();
  if(!rows.success||!Array.isArray(rows.results))return fail(503,"history_unavailable");
  return json({items:rows.results.map(x=>({id:x.id,title:x.title,format:x.format,storage_path:x.id,created_at:x.created_at}))});
 }
 if(url.pathname==="/native/quota"&&request.method==="GET")return json({ownerId:access.userId,used:access.isAdmin?0:await readNativeQuota(env.MIGRATION_DB,access.userId)});
 if(url.pathname==="/native/brand"&&mutation)return saveBrand(request,env,access);
 if(url.pathname==="/native/brand/logo"&&mutation)return uploadLogo(request,env,access);
 if(url.pathname==="/native/generations"&&mutation)return saveGeneration(request,env,access);
 if(fileMatch&&request.method==="GET"){
  const row=await env.MIGRATION_DB.prepare("SELECT storage_key FROM vitrine_generations WHERE id=? AND owner_id=?").bind(fileMatch[1],access.userId).first();
  if(!row)return fail(404,"not_found");
  const object=await env.VITRINE_ASSETS.get(row.storage_key);
  if(!object)return fail(404,"not_found");
  return new Response(object.body,{headers:{...PRIVATE,"Content-Type":"image/png","Content-Disposition":"inline; filename=\"vitrine.png\""}});
 }
 return fail(404,"not_found");
}
