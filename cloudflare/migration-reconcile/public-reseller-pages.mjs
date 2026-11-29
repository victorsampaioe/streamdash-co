// Published-only reseller site and status snapshots. Shared validation for pull and read.
const SLUG=/^[a-z0-9][a-z0-9-]{1,79}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const str=(v,max=2000)=>typeof v==="string"&&v.length<=max;
const nullable=(v,check)=>v===null||check(v);
const num=v=>typeof v==="number"&&Number.isFinite(v);
const date=v=>str(v,64)&&Number.isFinite(Date.parse(v));
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v);
const bool=v=>typeof v==="boolean";
function project(v,spec){
 if(!obj(v))throw Error("public_page_invalid");
 const out={};
 for(const [k,check] of Object.entries(spec)){if(!check(v[k]))throw Error("public_field_invalid");out[k]=v[k];}
 return out;
}
const text=v=>str(v);
const optText=v=>nullable(v,text);
const optNumber=v=>nullable(v,num);
const optDate=v=>nullable(v,date);
const id=v=>typeof v==="string"&&UUID.test(v);
const slug=v=>typeof v==="string"&&SLUG.test(v);
const state=v=>str(v,32);
function list(value,limit,spec){
 if(!Array.isArray(value)||value.length>limit)throw Error("public_list_invalid");
 return value.map(v=>project(v,spec));
}
export function sanitizePublicPages(rows){
 if(!Array.isArray(rows)||rows.length>300)throw Error("public_pages_invalid");
 const keys=new Set();
 return rows.map(entry=>{
  if(!obj(entry)||!slug(entry.slug)||!["site","status","help"].includes(entry.kind)||!obj(entry.payload))throw Error("public_page_invalid");
  const key=entry.kind+":"+entry.slug;if(keys.has(key))throw Error("public_page_duplicate");keys.add(key);
  const p=entry.payload;
  if(entry.kind==="help"){
   const page=project(p.page,{name:text,tagline:optText,logo_url:optText,whatsapp:optText});
   const servers=list(p.page.servers,80,{id,name:text,status:v=>["unknown","down","dns_issue","unstable","up"].includes(v),checked_at:optDate});
   const ids=new Set(servers.map(v=>v.id));
   const pairs=new Set();
   if(!Array.isArray(p.resolutions)||p.resolutions.length>560)throw Error("help_memory_invalid");
   const resolutions=p.resolutions.map(r=>{
    if(!obj(r)||!ids.has(r.server_id)||!["buffer","black","login","vod","live","audio","other"].includes(r.error_kind))throw Error("help_memory_invalid");
    const key=r.server_id+":"+r.error_kind;if(pairs.has(key))throw Error("help_memory_duplicate");pairs.add(key);
    return {server_id:r.server_id,error_kind:r.error_kind,items:list(r.items,3,{solution:v=>str(v,800)&&v.length>=10,outcome:v=>v==="resolved"})};
   });
   return {kind:entry.kind,slug:entry.slug,payload:{page:{...page,servers},resolutions}};
  }
  if(entry.kind==="status"){
   const head=project(p,{name:text,description:text,checked_at:date});
   return {kind:entry.kind,slug:entry.slug,payload:{...head,servers:list(p.servers,50,{id,name:text,description:optText,current_status:state,dns_status:state,dns_enabled:bool,last_checked_at:optDate,last_dns_check_at:optDate,monitoring_paused:bool,last_latency_ms:optNumber})}};
  }
  const page=project(p.page,{slug,display_name:text,tagline:optText,intro:optText,logo_url:optText,primary_color:text,accent_color:text,whatsapp:optText,telegram:optText,show_servers:bool,show_dns:bool,show_novidades:bool});
  if(page.slug!==entry.slug)throw Error("public_slug_mismatch");
  return {kind:entry.kind,slug:entry.slug,payload:{page,servers:list(p.servers,1000,{id,name:text,status:state,health:optNumber,latency_ms:optNumber,last_checked_at:optDate,dns:optText}),news:list(p.news,60,{kind:state,name:text,category:optText,detected_at:date})}};
 });
}
export async function refreshPublicResellerPages(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("public_pages_unconfigured");
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)throw Error("public_pages_gate_closed");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("public_pages_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const path="/api/public/migration/shadow-metadata",resource="public_reseller_pages",ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",path,resource,"0"].join("\n")));
 const res=await fetchImpl("https://streammonitor.site"+path+"?resource="+resource+"&page=0",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("")}});
 if(!res.ok||!res.headers.get("content-type")?.startsWith("application/json"))throw Error("public_pages_source_unavailable");
 const raw=await res.text();if(raw.length>750000)throw Error("public_pages_oversize");
 const data=JSON.parse(raw);
 if(data.ok!==true||data.schema_version!==1||data.resource!==resource||data.mode!=="SHADOW_ONLY"||data.page!==0||data.has_more!==false||!Number.isSafeInteger(data.source_time_ms)||Math.abs(Date.now()-data.source_time_ms)>30000||!Array.isArray(data.records)||data.total_count!==data.records.length)throw Error("public_pages_snapshot_invalid");
 const rows=sanitizePublicPages(data.records);
 await db.prepare("INSERT INTO migration_public_reseller_pages(id,source_time_ms,rows_json) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,rows_json=excluded.rows_json WHERE excluded.source_time_ms>=migration_public_reseller_pages.source_time_ms").bind(data.source_time_ms,JSON.stringify(rows)).run();
 return rows.length;
}
export async function readPublicResellerPage(db,kind,requestedSlug,now=Date.now(),memory=null){
 if(!["site","status","help"].includes(kind)||!slug(requestedSlug))return {status:404};
 if(!db)return {status:503};
 const row=await db.prepare("SELECT rows_json,source_time_ms FROM migration_public_reseller_pages WHERE id=1 AND source_time_ms BETWEEN ? AND ?").bind(now-90000,now+5000).first();
 if(!row||!Number.isSafeInteger(row.source_time_ms)||row.source_time_ms<now-90000||row.source_time_ms>now+5000||!str(row.rows_json,750000))return {status:503};
 const entry=sanitizePublicPages(JSON.parse(row.rows_json)).find(r=>r.kind===kind&&r.slug===requestedSlug);
 if(!entry)return {status:404};
 if(kind==="help"){
  if(memory){
   if(!id(memory.server_id)||!["buffer","black","login","vod","live","audio","other"].includes(memory.error_kind))return {status:400};
   if(!entry.payload.page.servers.some(s=>s.id===memory.server_id))return {status:404};
   return {status:200,page:entry.payload.resolutions.find(r=>r.server_id===memory.server_id&&r.error_kind===memory.error_kind)?.items??[]};
  }
  return {status:200,page:entry.payload.page};
 }
 return {status:200,page:entry.payload};
}
