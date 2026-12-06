const ROOT="/native/video-lab",PREFIX="native-video-lab/v1/",MAX=16*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADERS={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const json=(data,status=200)=>Response.json(data,{status,headers:HEADERS});
const fail=(status,error)=>json({error},status);
async function admin(request,env,mutation){
 if(!env.CORE)return null;
 const headers={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 if(mutation)headers["x-csrf-token"]=request.headers.get("x-csrf-token")||"";
 const s=await env.CORE.fetch(new Request(new URL(mutation?"/auth/authorize":"/auth/me","https://staging.streammonitor.site"),{method:mutation?"POST":"GET",headers}));
 if(!s.ok)return null;
 const session=await s.json();
 if(!UUID.test(session?.user?.id||"")||!Array.isArray(session.roles)||!session.roles.includes("admin"))return null;
 const a=await env.CORE.fetch(new Request("https://staging.streammonitor.site/v1/account/access",{headers:{cookie:headers.cookie,Accept:"application/json"}}));
 if(!a.ok)return null;
 const access=await a.json();
 return access.ok===true&&access.mode==="STAGING_READ_ONLY"&&access.authoritative===false&&access.state==="admin"?session.user.id:null;
}
const fields=["title","description","seconds","width","height"];
const range=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function metadata(v){
 return v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k))&&typeof v.title==="string"&&v.title.trim().length>=2&&v.title.length<=100&&typeof v.description==="string"&&v.description.length<=350&&range(v.seconds,1,120)&&range(v.width,128,2160)&&range(v.height,128,3840)&&v.width/v.height>=.47&&v.width/v.height<=.70;
}
const projection="id,title,description,storage_path,duration_seconds,width,height,size_bytes,active,sort_order,created_at";
export async function handleVideoLab(request,env,url){
 if(env.NATIVE_VIDEO_LAB_ENABLED!=="true"||!env.MIGRATION_DB||!env.VITRINE_ASSETS)return fail(503,"video_lab_not_configured");
 if(url.search||!["GET","POST","HEAD"].includes(request.method))return fail(400,"invalid_request");
 const mutation=request.method==="POST";
 if(mutation&&(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site"))return fail(403,"origin_denied");
 const actor=await admin(request,env,mutation);if(!actor)return fail(403,"admin_required");
 const db=env.MIGRATION_DB,bucket=env.VITRINE_ASSETS;
 if(url.pathname===ROOT&&request.method==="GET"){
  const r=await db.prepare("SELECT "+projection+" FROM migration_video_lab_models WHERE deleted_at IS NULL ORDER BY sort_order,created_at DESC LIMIT 151").all();
  if(!r.success||!Array.isArray(r.results)||r.results.length>150)return fail(503,"catalog_unavailable");
  const models=[];for(const row of r.results){
   if(!UUID.test(row.id)||row.storage_path!==PREFIX+row.id+".mp4")return fail(503,"invalid_object_key");
   const object=await bucket.head(row.storage_path);if(!object||object.size!==row.size_bytes)return fail(503,"video_missing");
   models.push({...row,active:row.active===1,video_url:"/cf-api/v1/vitrine/video-lab/file/"+row.id});
  }
  return json({models,is_admin:true});
 }
 if(url.pathname===ROOT+"/create"&&mutation){
  const length=Number(request.headers.get("content-length"));if(!Number.isSafeInteger(length)||length<1024||length>MAX+65536)return fail(413,"video_too_large");
  if(!request.headers.get("content-type")?.startsWith("multipart/form-data;"))return fail(415,"invalid_type");
  const f=await request.formData().catch(()=>null);if(!f||[...f.keys()].length!==2||f.getAll("video").length!==1||f.getAll("metadata").length!==1)return fail(400,"invalid_form");
  const file=f.get("video"),raw=f.get("metadata");
  let m;try{if(typeof raw!=="string"||raw.length>2000)return fail(400,"invalid_metadata");m=JSON.parse(raw)}catch{return fail(400,"invalid_metadata")}
  if(!metadata(m)||!file||typeof file==="string"||!["video/mp4","application/mp4",""].includes(file.type)||!range(file.size,1024,MAX))return fail(400,"invalid_video");
  const signature=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(String.fromCharCode(...signature.slice(4,8))!=="ftyp")return fail(400,"invalid_mp4");
  const count=await db.prepare("SELECT count(*) AS n FROM migration_video_lab_models WHERE deleted_at IS NULL").first();
  if(!count||count.n>=150)return fail(409,"catalog_full");
  const id=crypto.randomUUID(),key=PREFIX+id+".mp4";
  const object=await bucket.put(key,file,{httpMetadata:{contentType:"video/mp4",cacheControl:"private, no-store"},onlyIf:{etagDoesNotMatch:"*"}});
  if(!object||object.size!==file.size)return fail(503,"r2_write_failed");
  // Do not delete on uncertain D1 response. A private orphan is safe to reconcile later.
  const r=await db.prepare("INSERT INTO migration_video_lab_models(id,title,description,storage_path,duration_seconds,width,height,size_bytes,active,created_at,created_by) VALUES(?,?,?,?,?,?,?,?,1,?,?)").bind(id,m.title.trim(),m.description.trim(),key,m.seconds,m.width,m.height,file.size,new Date().toISOString(),actor).run();
  if(!r.success||r.meta?.changes!==1)return fail(503,"metadata_write_failed");
  return json({created:true,id},201);
 }
 if([ROOT+"/toggle",ROOT+"/remove"].includes(url.pathname)&&mutation){
  if(Number(request.headers.get("content-length")||0)>1000)return fail(413,"invalid_payload");
  const raw=await request.text();if(raw.length>1000)return fail(413,"invalid_payload");
  let b;try{b=JSON.parse(raw)}catch{return fail(400,"invalid_payload")}
  const remove=url.pathname.endsWith("/remove");
  if(!b||typeof b!=="object"||Array.isArray(b)||!UUID.test(b.id||"")||Object.keys(b).length!==(remove?1:2)||(!remove&&typeof b.active!=="boolean"))return fail(400,"invalid_payload");
  const row=await db.prepare("SELECT storage_path,deleted_at FROM migration_video_lab_models WHERE id=?").bind(b.id).first();
  if(!row||row.storage_path!==PREFIX+b.id+".mp4")return fail(404,"not_found");
  if(remove){
   const r=await db.prepare("UPDATE migration_video_lab_models SET active=0,deleted_at=COALESCE(deleted_at,?) WHERE id=?").bind(new Date().toISOString(),b.id).run();
   if(!r.success)return fail(503,"disable_failed");
   await bucket.delete(row.storage_path);
   return json({deleted:true});
  }
  if(row.deleted_at)return fail(404,"not_found");
  const r=await db.prepare("UPDATE migration_video_lab_models SET active=? WHERE id=? AND deleted_at IS NULL").bind(b.active?1:0,b.id).run();
  return r.success&&r.meta?.changes===1?json({updated:true}):fail(503,"update_failed");
 }
 const match=/^\/native\/video-lab\/file\/([0-9a-f-]{36})$/.exec(url.pathname);
 if(match&&UUID.test(match[1])&&["GET","HEAD"].includes(request.method)){
  const row=await db.prepare("SELECT storage_path,size_bytes FROM migration_video_lab_models WHERE id=? AND deleted_at IS NULL").bind(match[1]).first();
  if(!row||row.storage_path!==PREFIX+match[1]+".mp4")return fail(404,"not_found");
  const head=await bucket.head(row.storage_path);if(!head||head.size!==row.size_bytes)return fail(404,"not_found");
  const headers={...HEADERS,"Content-Type":"video/mp4","Accept-Ranges":"bytes","Content-Length":String(head.size)};
  if(request.method==="HEAD")return new Response(null,{headers});
  const raw=request.headers.get("range");
  if(raw){
   const m=/^bytes=(\d*)-(\d*)$/.exec(raw);
   let start,end;
   if(m&&m[1]){start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),head.size-1):head.size-1;}
   else if(m&&m[2]){start=Math.max(0,head.size-Number(m[2]));end=head.size-1;}
   if(!range(start,0,head.size-1)||!range(end,start,head.size-1))return new Response(null,{status:416,headers:{...HEADERS,"Content-Range":"bytes */"+head.size}});
   const object=await bucket.get(row.storage_path,{range:{offset:start,length:end-start+1}});if(!object?.body)return fail(404,"not_found");
   return new Response(object.body,{status:206,headers:{...headers,"Content-Length":String(end-start+1),"Content-Range":"bytes "+start+"-"+end+"/"+head.size}});
  }
  const object=await bucket.get(row.storage_path);return object?.body?new Response(object.body,{headers}):fail(404,"not_found");
 }
 return fail(404,"not_found");
}
