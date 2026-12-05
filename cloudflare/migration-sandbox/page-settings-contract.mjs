const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const txt=(v,max,n=false)=>(n&&v===null)||(typeof v==="string"&&v.length<=max);
const bool=v=>typeof v==="boolean";
const slug=v=>typeof v==="string"&&/^[a-z0-9-]{1,64}$/.test(v);
const color=v=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v);
const pf=["id","slug","display_name","tagline","intro","logo_url","primary_color","accent_color","whatsapp","telegram","show_servers","show_dns","show_novidades","published"];
const sf=["slug","display_name","description","is_public"];
const vf=["id","name","public_display_name","public_dns_label","show_on_reseller_page"];
export function validPage(v){return exact(v,pf)&&uuid(v.id)&&slug(v.slug)&&txt(v.display_name,500)&&txt(v.tagline,1000)&&txt(v.intro,4000,true)&&txt(v.logo_url,2048,true)&&color(v.primary_color)&&color(v.accent_color)&&txt(v.whatsapp,100,true)&&txt(v.telegram,200,true)&&["show_servers","show_dns","show_novidades","published"].every(k=>bool(v[k]));}
export function validStatus(v){return exact(v,sf)&&slug(v.slug)&&txt(v.display_name,500)&&txt(v.description,1000)&&bool(v.is_public);}
export function validServer(v){return exact(v,vf)&&uuid(v.id)&&txt(v.name,500)&&txt(v.public_display_name,500,true)&&txt(v.public_dns_label,500,true)&&bool(v.show_on_reseller_page);}
export function validatePageSettingsExport(d,now=Date.now()){
 if(!d||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!=="page_settings_snapshot"||d.page!==0||d.has_more!==false||d.total_count!==1||!Number.isSafeInteger(d.source_time_ms)||Math.abs(now-d.source_time_ms)>30000||!Array.isArray(d.records)||d.records.length!==1)throw Error("page_settings_invalid");
 const r=d.records[0];if(!exact(r,["pages","status","servers"])||Object.values(r).some(x=>!Array.isArray(x)||x.length>1000))throw Error("page_settings_incomplete");
 const map=new Map(),ids=new Set();
 const get=id=>{if(!uuid(id))throw Error("invalid_owner");if(!map.has(id))map.set(id,{page:null,status:null,servers:[]});return map.get(id)};
 for(const [kind,rows,validate] of [["page",r.pages,validPage],["status",r.status,validStatus]])for(const row of rows){const {owner_id,...v}=row;const x=get(owner_id);if(x[kind]!==null||!validate(v))throw Error("invalid_settings");x[kind]=v;}
 for(const row of r.servers){const {owner_id,...v}=row;if(!validServer(v)||ids.has(v.id))throw Error("invalid_server");ids.add(v.id);get(owner_id).servers.push(v);}
 return [...map].map(([owner_id,payload])=>({owner_id,payload_json:JSON.stringify(payload)}));
}
