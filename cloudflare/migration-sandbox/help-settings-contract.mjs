const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const txt=(v,n)=>v===null||(typeof v==="string"&&v.length<=n);
const fields=["slug","display_name","tagline","logo_url","whatsapp"];
export function validHelp(v,primary){
 return exact(v,primary?[...fields,"enabled"]:fields)&&typeof v.slug==="string"&&/^[a-z0-9-]{1,64}$/.test(v.slug)&&typeof v.display_name==="string"&&v.display_name.length<=100&&txt(v.tagline,240)&&txt(v.logo_url,2048)&&txt(v.whatsapp,80)&&(!primary||typeof v.enabled==="boolean");
}
export function validateHelpExport(d,now=Date.now()){
 if(!d||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!=="help_settings_snapshot"||d.page!==0||d.has_more!==false||d.total_count!==1||!Number.isSafeInteger(d.source_time_ms)||Math.abs(d.source_time_ms-now)>30000||!Array.isArray(d.records)||d.records.length!==1)throw Error("help_snapshot_invalid");
 const r=d.records[0];
 if(!exact(r,["help","legacy","links"])||!Array.isArray(r.help)||r.help.length>1000||!Array.isArray(r.legacy)||r.legacy.length>1000||!Array.isArray(r.links)||r.links.length>5000)throw Error("help_export_invalid");
 const map=new Map();
 const get=id=>{if(!uuid(id))throw Error("help_owner_invalid");if(!map.has(id))map.set(id,{settings:null,legacy:null,selected:[]});return map.get(id)};
 for(const [kind,rows] of [["settings",r.help],["legacy",r.legacy]])for(const row of rows){
  const {owner_id,...v}=row;
  const item=get(owner_id);
  if(item[kind]!==null||!validHelp(v,kind==="settings"))throw Error("help_settings_invalid");
  item[kind]=v;
 }
 for(const link of r.links){if(!exact(link,["owner_id","server_id"])||!uuid(link.server_id))throw Error("help_link_invalid");const item=get(link.owner_id);if(item.selected.includes(link.server_id))throw Error("help_link_duplicate");item.selected.push(link.server_id)}
 return [...map].map(([owner_id,payload])=>({owner_id,payload_json:JSON.stringify(payload)}));
}
