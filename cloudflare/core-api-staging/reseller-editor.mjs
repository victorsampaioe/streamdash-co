import {handleAccessRead} from "./access-read.mjs";
const H={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const response=(b,status=200)=>Response.json(b,{status,headers:H});
const id=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const text=(v,n)=>typeof v==="string"&&v.length<=n;
const opt=(v,n)=>v===null||text(v,n);
const flag=v=>typeof v==="boolean";
const color=v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v);
const SLUG=/^[a-z0-9][a-z0-9-]{1,39}$/;
const defs={
 site:{source:"reseller_site",fields:["slug","display_name","tagline","intro","logo_url","primary_color","accent_color","whatsapp","telegram","show_servers","show_dns","show_novidades","published"],flags:["show_servers","show_dns","show_novidades","published"]},
 status:{source:"reseller_status",fields:["slug","display_name","description","is_public"],flags:["is_public"]},
 help:{source:"reseller_help",fields:["slug","display_name","tagline","logo_url","whatsapp","enabled"],flags:["enabled"]}
};
function project(row,d){if(!row)return null;const out={};for(const key of d.fields)out[key]=d.flags.includes(key)?row[key]===1||row[key]===true:row[key];return out;}
export function validateEditor(kind,p){
 if(!p||!defs[kind]||!SLUG.test(p.slug||"")||!text(p.display_name,100)||p.display_name.trim().length<2)throw Error("invalid_settings");
 if(kind==="status"){
  if(p.slug.length<3||p.display_name.length>80||!text(p.description,240)||!flag(p.is_public))throw Error("invalid_settings");
 }else{
  if(!text(p.tagline,160)||!opt(p.logo_url,1500)||!opt(p.whatsapp,80))throw Error("invalid_settings");
  if(p.logo_url){let u;try{u=new URL(p.logo_url)}catch{throw Error("invalid_logo");}if(u.protocol!=="https:"||u.username||u.password)throw Error("invalid_logo");}
  if(kind==="site"&&(!opt(p.intro,1500)||!opt(p.telegram,100)||!color(p.primary_color)||!color(p.accent_color)||defs.site.flags.some(k=>!flag(p[k]))))throw Error("invalid_settings");
  if(kind==="help"&&(!flag(p.enabled)||!Array.isArray(p.selected)||p.selected.length>80||p.selected.some(v=>!id(v))||new Set(p.selected).size!==p.selected.length))throw Error("invalid_settings");
 }
 const out=project(p,defs[kind]);
 if(kind==="help")out.selected=p.selected;
 return out;
}
export function validateServerPatch(p){
 if(!p||typeof p!=="object"||Array.isArray(p)||!Object.keys(p).length||Object.keys(p).some(k=>!["show_on_reseller_page","public_display_name","public_dns_label"].includes(k)))throw Error("invalid_patch");
 if("show_on_reseller_page" in p&&!flag(p.show_on_reseller_page))throw Error("invalid_patch");
 for(const k of ["public_display_name","public_dns_label"])if(k in p&&!opt(p[k],120))throw Error("invalid_patch");
 return p;
}
async function fresh(db,resources){
 for(const resource of resources){
  const r=await db.prepare("SELECT status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module=?").bind("auto_shadow_"+resource).first();
  const raw=String(r?.last_checked_at||""),t=Date.parse(raw.includes("T")?raw:raw.replace(" ","T")+"Z");
  if(r?.status!=="metadata_synced"||!Number.isSafeInteger(r.source_count)||r.source_count!==r.edge_count||!Number.isFinite(t)||t<Date.now()-30*60000||t>Date.now()+60000)return false;
 }return true;
}
async function source(db,kind,owner){
 const d=defs[kind],r=await db.prepare("SELECT "+d.fields.join(",")+" FROM migration_"+d.source+"_stage s WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table=? AND t.source_id=s.owner_id)").bind(owner,d.source).first();
 return project(r,d);
}
async function settings(db,kind,owner){
 const pilot=await db.prepare("SELECT payload_json FROM migration_reseller_editor_pilot WHERE owner_id=? AND kind=?").bind(owner,kind).first();
 return pilot?JSON.parse(pilot.payload_json):source(db,kind,owner);
}
async function servers(db,owner){
 const rows=await db.prepare("SELECT s.id,s.name,s.public_display_name,s.public_dns_label,s.show_on_reseller_page,p.payload_json FROM migration_reseller_server_public_stage s LEFT JOIN migration_reseller_server_public_pilot p ON p.server_id=s.id AND p.owner_id=s.owner_id WHERE s.owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='reseller_server_public' AND t.source_id=s.id) ORDER BY s.name LIMIT 1001").bind(owner).all();
 if(!rows.success||rows.results.length>1000)throw Error("server_snapshot_invalid");
 return rows.results.map(({payload_json,...row})=>({...row,show_on_reseller_page:row.show_on_reseller_page===1,...(payload_json?validateServerPatch(JSON.parse(payload_json)):{})}));
}
async function readBody(request){
 const r=request.body?.getReader();if(!r)throw Error("invalid_body");let n=0,s="";const d=new TextDecoder();
 for(;;){const x=await r.read();if(x.done)break;n+=x.value.byteLength;if(n>65536){await r.cancel();throw Error("invalid_body");}s+=d.decode(x.value,{stream:true});}
 return JSON.parse(s+d.decode());
}
export async function handleResellerEditor(request,env,url){
 const m=/^\/cf-api\/v1\/reseller-editor\/(site|status|help|servers)$/.exec(url.pathname);
 if(!m||url.search)return response({error:"invalid_route"},400);
 if(!["GET","POST"].includes(request.method))return response({error:"method_not_allowed"},405);
 const ah={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:ah}));
 if(!auth.ok)return response({error:"unauthorized"},auth.status===401?401:503);
 const session=await auth.json(),owner=session?.user?.id;
 if(!id(owner))return response({error:"unauthorized"},401);
 const db=env.MIGRATION_DB;if(!db)return response({error:"unavailable"},503);
 const access=await handleAccessRead(db,owner,Date.now(),"premium");
 if(access.status!==200)return response({error:"access_unavailable"},access.status);
 if(!["admin","subscription_active","reseller_credits"].includes(access.body.state))return response({error:"subscription_required"},403);
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return response({error:"pilot_closed"},503);
 const kind=m[1],resources=kind==="help"?["reseller_help","reseller_site","reseller_help_links","reseller_server_public"]:kind==="servers"?["reseller_server_public"]:[defs[kind].source];
 if(!await fresh(db,resources))return response({error:"settings_snapshot_stale"},503);
 if(request.method==="GET"){
  if(kind==="servers")return response({ok:true,rows:await servers(db,owner)});
  const current=await settings(db,kind,owner);
  if(kind!=="help")return response({ok:true,settings:current?{...current,owner_id:owner}:null});
  const list=await servers(db,owner),ids=new Set(list.map(s=>s.id));
  const membership=await db.prepare("SELECT server_id FROM migration_reseller_help_links_stage l WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='reseller_help_links' AND t.source_id=l.link_id)").bind(owner).all();
  if(!membership.success)throw Error("membership_unavailable");
  const selected=(current?.selected??membership.results.map(x=>x.server_id)).filter(x=>ids.has(x));
  return response({ok:true,account:{userId:owner,settings:current,legacy:await settings(db,"site",owner),servers:list.map(({id,name})=>({id,name})),selected}});
 }
 // Changes in this isolated environment do not publish to the production domain.
 if(env.MIGRATION_RESELLER_EDITOR_PILOT!=="true"||!String(env.MIGRATION_RESELLER_EDITOR_TEST_OWNERS||"").split(",").includes(owner))return response({error:"Edição disponível somente na homologação autorizada."},503);
 if(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return response({error:"forbidden"},403);
 const c=await env.CORE.fetch(new Request(new URL("/auth/csrf",url.origin),{headers:ah}));const csrf=c.ok?(await c.json()).csrf:null;
 if(typeof csrf!=="string"||!/^[a-f0-9]{64}$/.test(csrf)||request.headers.get("x-csrf-token")!==csrf)return response({error:"csrf_invalid"},403);
 try{
  const p=await readBody(request);
  if(kind==="servers"){
   const patch=validateServerPatch(p.patch),list=await servers(db,owner),ids=p.ids;
   if(!Array.isArray(ids)||!ids.length||ids.length>1000||new Set(ids).size!==ids.length||ids.some(x=>!id(x)||!list.some(s=>s.id===x)))return response({error:"server_not_found"},404);
   const selected=list.filter(s=>ids.includes(s.id)).map(s=>({id:s.id,patch:{show_on_reseller_page:s.show_on_reseller_page,public_display_name:s.public_display_name,public_dns_label:s.public_dns_label,...patch}}));
   const r=await db.prepare("INSERT INTO migration_reseller_server_public_pilot(owner_id,server_id,payload_json) SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.patch') FROM json_each(?) WHERE 1=1 ON CONFLICT(owner_id,server_id) DO UPDATE SET payload_json=excluded.payload_json").bind(owner,JSON.stringify(selected)).run();
   if(!r.success)throw Error("save_failed");return response({ok:true,mode:"STAGING_PILOT"});
  }
  const v=validateEditor(kind,p.settings);
  if(kind==="help"){const list=await servers(db,owner);if(v.selected.some(x=>!list.some(s=>s.id===x)))return response({error:"server_not_found"},404);}
  const duplicate=await db.prepare("SELECT owner_id FROM migration_"+defs[kind].source+"_stage s WHERE slug=? AND owner_id<>? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table=? AND t.source_id=s.owner_id) LIMIT 1").bind(v.slug,owner,defs[kind].source).first();
  if(duplicate)return response({error:"Este endereço já está em uso."},409);
  const r=await db.prepare("INSERT INTO migration_reseller_editor_pilot(owner_id,kind,slug,payload_json,updated_at_ms) VALUES(?,?,?,?,?) ON CONFLICT(owner_id,kind) DO UPDATE SET slug=excluded.slug,payload_json=excluded.payload_json,updated_at_ms=excluded.updated_at_ms").bind(owner,kind,v.slug,JSON.stringify(v),Date.now()).run();
  if(!r.success)throw Error("save_failed");return response({ok:true,slug:v.slug,mode:"STAGING_PILOT"});
 }catch(e){return response({error:String(e?.message||"").includes("UNIQUE")?"Este endereço já está em uso.":"Não foi possível salvar a configuração."},String(e?.message||"").startsWith("invalid_")?400:503);}
}
