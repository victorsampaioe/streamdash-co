import {handleAccessRead} from "./access-read.mjs";
const H={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const reply=(b,status=200)=>Response.json(b,{status,headers:H});
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const CHUNK=6*1024*1024,MAX=100*1024*1024;
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const key=id=>"migration-staging/v1/video-models/"+id+".mp4";
export function validateVideoMeta(v){
 if(!v||typeof v.title!=="string"||v.title.trim().length<2||v.title.trim().length>100||typeof v.description!=="string"||v.description.length>350||!/^templates\/[a-f0-9-]{36}\.mp4$/i.test(v.path||"")||!integer(v.seconds,1,120)||!integer(v.width,128,2160)||!integer(v.height,128,3840)||v.width/v.height<.47||v.width/v.height>.70||!integer(v.bytes,1024,MAX))throw Error("invalid_metadata");
 const id=v.path.slice(10,-4);if(!uuid(id))throw Error("invalid_metadata");return {...v,id};
}
export function rangeFor(raw,size){
 if(!raw)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(raw);if(!m||(!m[1]&&!m[2]))throw Error("invalid_range");
 let start,end;
 if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)throw Error("invalid_range");start=Math.max(0,size-suffix);end=size-1;}
 else {start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start<0||end<start)throw Error("invalid_range");return {offset:start,length:end-start+1};
}
async function body(request,max){
 const r=request.body?.getReader();if(!r)throw Error("invalid_body");
 const chunks=[];let n=0;for(;;){const x=await r.read();if(x.done)break;n+=x.value.byteLength;if(n>max){await r.cancel();throw Error("body_too_large");}chunks.push(x.value);}
 const out=new Uint8Array(n);let offset=0;for(const x of chunks){out.set(x,offset);offset+=x.byteLength;}return out;
}
const json=async r=>JSON.parse(new TextDecoder().decode(await body(r,8192)));
async function catalog(db){
 const a=await db.prepare("SELECT status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module='auto_shadow_video_models'").first();
 const raw=String(a?.last_checked_at||""),t=Date.parse(raw.includes("T")?raw:raw.replace(" ","T")+"Z");
 if(a?.status!=="metadata_synced"||!Number.isSafeInteger(a.source_count)||a.source_count!==a.edge_count||!Number.isFinite(t)||t<Date.now()-1800000||t>Date.now()+60000)throw Error("catalog_stale");
 const r=await db.prepare("SELECT s.id,s.title,s.description,s.duration_seconds,s.width,s.height,s.size_bytes,COALESCE(o.active,s.active) AS active,s.sort_order,s.created_at,b.object_key,b.bytes AS copied_bytes,COALESCE(o.deleted,0) AS deleted FROM migration_video_models_stage s LEFT JOIN migration_video_model_blobs b ON b.id=s.id LEFT JOIN migration_video_model_overrides_pilot o ON o.id=s.id WHERE NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='video_models' AND t.source_id=s.id) UNION ALL SELECT id,title,description,duration_seconds,width,height,size_bytes,active,sort_order,created_at,object_key,size_bytes,0 FROM migration_video_models_pilot ORDER BY sort_order,created_at DESC LIMIT 151").all();
 if(!r.success||r.results.length>150)throw Error("catalog_invalid");return r.results.filter(x=>!x.deleted);
}
export async function handleVideoModels(request,env,url){
 const m=/^\/cf-api\/v1\/video-models\/(list|stream|start|part|finish|abort|register|toggle|remove)$/.exec(url.pathname);
 if(!m)return reply({error:"not_found"},404);
 const action=m[1],method=action==="list"||action==="stream"?"GET":action==="part"?"PUT":"POST";
 if(request.method!==method&&!(action==="stream"&&request.method==="HEAD"))return reply({error:"method_not_allowed"},405);
 if(url.search&&!["stream","part"].includes(action))return reply({error:"invalid_query"},400);
 const ah={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:ah}));
 if(!auth.ok)return reply({error:"unauthorized"},auth.status===401?401:503);
 const s=await auth.json(),owner=s?.user?.id;if(!uuid(owner))return reply({error:"unauthorized"},401);
 const db=env.MIGRATION_DB,bucket=env.VIDEO_MODEL_ASSETS;if(!db||!bucket)return reply({error:"unavailable"},503);
 const access=await handleAccessRead(db,owner,Date.now(),"premium");
 if(access.status!==200)return reply({error:"access_unavailable"},access.status);
 if(!["admin","subscription_active","reseller_credits"].includes(access.body.state))return reply({error:"subscription_required"},403);
 const admin=access.body.state==="admin"&&s.roles?.includes("admin");if(access.body.state==="admin"&&!admin)return reply({error:"admin_unverified"},403);
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();if(gate?.enabled!==0)return reply({error:"pilot_closed"},503);
 if(action==="list"||action==="stream"){
  const rows=(await catalog(db)).filter(x=>admin||x.active===1);
  if(action==="list"){
   const ready=rows.filter(x=>x.object_key===key(x.id)&&x.copied_bytes===x.size_bytes);
   return reply({models:ready.map(({object_key,copied_bytes,deleted,...x})=>({...x,active:x.active===1,storage_path:"templates/"+x.id+".mp4",video_url:url.origin+"/cf-api/v1/video-models/stream?id="+x.id})),is_admin:admin,pending_count:rows.length-ready.length});
  }
  const id=url.searchParams.get("id");if(url.searchParams.size!==1||!uuid(id))return reply({error:"invalid_id"},400);
  const x=rows.find(r=>r.id===id&&r.object_key===key(id)&&r.copied_bytes===r.size_bytes);if(!x)return reply({error:"not_found"},404);
  const head=await bucket.head(x.object_key);if(!head||head.size!==x.size_bytes||head.httpMetadata?.contentType!=="video/mp4")return reply({error:"video_unavailable"},503);
  let range;try{range=rangeFor(request.headers.get("range"),head.size);}catch{return new Response(null,{status:416,headers:{...H,"Content-Range":"bytes */"+head.size}});}
  const headers={...H,"Content-Type":"video/mp4","Accept-Ranges":"bytes","Content-Length":String(range?.length??head.size)};
  if(range)headers["Content-Range"]="bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+head.size;
  if(request.method==="HEAD")return new Response(null,{status:range?206:200,headers});
  const o=await bucket.get(x.object_key,range?{range}:{});if(!o)return reply({error:"video_unavailable"},503);
  return new Response(o.body,{status:range?206:200,headers});
 }
 if(!admin)return reply({error:"admin_only"},403);
 if(env.MIGRATION_VIDEO_MODELS_PILOT!=="true"||!String(env.MIGRATION_VIDEO_MODEL_TEST_OWNERS||"").split(",").includes(owner))return reply({error:"Homologação administrativa ainda não liberada."},503);
 if(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return reply({error:"forbidden"},403);
 const c=await env.CORE.fetch(new Request(new URL("/auth/csrf",url.origin),{headers:ah}));const csrf=c.ok?(await c.json()).csrf:null;
 if(typeof csrf!=="string"||!/^[a-f0-9]{64}$/.test(csrf)||request.headers.get("x-csrf-token")!==csrf)return reply({error:"csrf_invalid"},403);
 try{
  if(action==="start"){
   const p=await json(request);if(!integer(p.bytes,1024,MAX))return reply({error:"invalid_size"},400);
   const count=await db.prepare("SELECT COUNT(*) AS n FROM migration_video_uploads_pilot WHERE owner_id=? AND state IN('open','completing') AND expires_at_ms>?").bind(owner,Date.now()).first();
   if((count?.n??0)>=2)return reply({error:"upload_limit"},429);
   const id=crypto.randomUUID(),objectKey=key(id),u=await bucket.createMultipartUpload(objectKey,{httpMetadata:{contentType:"video/mp4"}});
   const r=await db.prepare("INSERT INTO migration_video_uploads_pilot VALUES(?,?,?,?,?,?,'open')").bind(id,owner,objectKey,u.uploadId,p.bytes,Date.now()+3600000).run();
   if(!r.success){await u.abort();throw Error("upload_save_failed");}return reply({id,chunk_size:CHUNK});
  }
  const p=action==="part"?{id:url.searchParams.get("id"),part:Number(url.searchParams.get("part"))}:await json(request);
  if(action!=="register"&&!uuid(p.id))return reply({error:"invalid_id"},400);
  if(action==="toggle"||action==="remove"){
   const rows=await catalog(db),row=rows.find(x=>x.id===p.id);
   if(!row)return reply({error:"not_found"},404);
   if(action==="toggle"&&typeof p.active!=="boolean")return reply({error:"invalid_active"},400);
   const pilot=await db.prepare("SELECT id,object_key FROM migration_video_models_pilot WHERE id=?").bind(p.id).first();
   if(pilot){
    await db.prepare("UPDATE migration_video_models_pilot SET active=? WHERE id=?").bind(action==="remove"?0:Number(p.active),p.id).run();
    if(action==="remove"){if(pilot.object_key!==key(p.id))throw Error("object_invalid");await bucket.delete(pilot.object_key);await db.prepare("DELETE FROM migration_video_models_pilot WHERE id=?").bind(p.id).run();}
   }else{
    // Never delete the source originals during staging.
    const r=await db.prepare("INSERT INTO migration_video_model_overrides_pilot(id,active,deleted) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET active=excluded.active,deleted=excluded.deleted").bind(p.id,action==="remove"?0:Number(p.active),action==="remove"?1:0).run();if(!r.success)throw Error("update_failed");
   }
   return reply(action==="remove"?{deleted:true}:{updated:true});
  }
  if(action==="register"){
   const v=validateVideoMeta(p),u=await db.prepare("SELECT * FROM migration_video_uploads_pilot WHERE id=? AND owner_id=? AND state='complete'").bind(v.id,owner).first();
   if(!u||u.object_key!==key(v.id)||u.bytes!==v.bytes)return reply({error:"upload_not_found"},404);
   const o=await bucket.head(u.object_key);if(!o||o.size!==v.bytes||o.httpMetadata?.contentType!=="video/mp4")return reply({error:"file_unverified"},409);
   const r=await db.prepare("INSERT INTO migration_video_models_pilot(id,owner_id,title,description,object_key,duration_seconds,width,height,size_bytes,active,created_at) VALUES(?,?,?,?,?,?,?,?,?,1,?) ON CONFLICT(id) DO NOTHING").bind(v.id,owner,v.title.trim(),v.description.trim(),u.object_key,v.seconds,v.width,v.height,v.bytes,new Date().toISOString()).run();
   const check=await db.prepare("SELECT id,owner_id,object_key FROM migration_video_models_pilot WHERE id=?").bind(v.id).first();if(!r.success||check?.owner_id!==owner||check.object_key!==u.object_key)throw Error("register_failed");return reply({id:v.id,created:true});
  }
  const u=await db.prepare("SELECT * FROM migration_video_uploads_pilot WHERE id=? AND owner_id=?").bind(p.id,owner).first();
  if(!u||u.object_key!==key(p.id)||u.expires_at_ms<Date.now())return reply({error:"upload_not_found"},404);
  if(u.state==="complete"&&action==="finish")return reply({path:"templates/"+u.id+".mp4"});
  if(u.state!=="open")return reply({error:"upload_not_open"},409);
  const upload=bucket.resumeMultipartUpload(u.object_key,u.upload_id),parts=Math.ceil(u.bytes/CHUNK);
  if(action==="abort"){await upload.abort();await db.prepare("UPDATE migration_video_uploads_pilot SET state='aborted' WHERE id=? AND state='open'").bind(u.id).run();return reply({ok:true});}
  if(action==="part"){
   if(url.searchParams.size!==2||!integer(p.part,1,parts))return reply({error:"invalid_part"},400);
   const expected=Math.min(CHUNK,u.bytes-(p.part-1)*CHUNK),data=await body(request,expected);
   if(data.length!==expected)return reply({error:"part_length_mismatch"},400);
   if(p.part===1&&String.fromCharCode(...data.subarray(4,8))!=="ftyp")return reply({error:"invalid_mp4"},400);
   const uploaded=await upload.uploadPart(p.part,data);
   const r=await db.prepare("INSERT INTO migration_video_upload_parts_pilot VALUES(?,?,?,?) ON CONFLICT(upload_id,part_number) DO UPDATE SET etag=excluded.etag,bytes=excluded.bytes").bind(u.id,p.part,uploaded.etag,data.length).run();
   if(!r.success)throw Error("part_save_failed");return reply({ok:true,part:p.part});
  }
  const rows=await db.prepare("SELECT part_number,etag,bytes FROM migration_video_upload_parts_pilot WHERE upload_id=? ORDER BY part_number").bind(u.id).all();
  if(!rows.success||rows.results.length!==parts||rows.results.some((x,i)=>x.part_number!==i+1||x.bytes!==Math.min(CHUNK,u.bytes-i*CHUNK)))return reply({error:"upload_incomplete"},409);
  const lock=await db.prepare("UPDATE migration_video_uploads_pilot SET state='completing' WHERE id=? AND state='open'").bind(u.id).run();if(lock.meta?.changes!==1)return reply({error:"upload_busy"},409);
  try{
   await upload.complete(rows.results.map(x=>({partNumber:x.part_number,etag:x.etag})));
  }catch(e){
   const h=await bucket.head(u.object_key);if(!h||h.size!==u.bytes){await db.prepare("UPDATE migration_video_uploads_pilot SET state='open' WHERE id=? AND state='completing'").bind(u.id).run();throw e;}
  }
  const h=await bucket.head(u.object_key);if(!h||h.size!==u.bytes||h.httpMetadata?.contentType!=="video/mp4")throw Error("file_unverified");
  const done=await db.prepare("UPDATE migration_video_uploads_pilot SET state='complete' WHERE id=? AND state='completing'").bind(u.id).run();if(!done.success||done.meta?.changes!==1)throw Error("complete_save_failed");
  return reply({path:"templates/"+u.id+".mp4"});
 }catch(e){return reply({error:e?.message==="body_too_large"?"Arquivo muito grande.":"Não foi possível concluir a operação."},e?.message==="body_too_large"?413:String(e?.message).startsWith("invalid_")?400:503);}
}
