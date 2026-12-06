// Published-only landing contract. Separate manifest avoids invalidating older status/help snapshots.
const SLUG=/^[a-z0-9-]{1,64}$/;
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const txt=(v,max,nullable=false)=>(nullable&&v===null)||(typeof v==="string"&&v.length<=max);
const num=v=>v===null||(typeof v==="number"&&Number.isFinite(v)&&v>=0);
const color=v=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v);
const https=v=>{if(v===null)return true;try{const u=new URL(v);return txt(v,2048)&&u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}};
const fields=["slug","display_name","tagline","intro","logo_url","primary_color","accent_color","whatsapp","telegram","show_servers","show_dns","show_novidades"];
const serverFields=["id","name","status","health","latency_ms","last_checked_at","dns"];
const newsFields=["kind","name","category","detected_at"];
export function validateLanding(p,slug){
 if(!SLUG.test(slug)||!exact(p,["page","servers","news"])||!exact(p.page,fields)||JSON.stringify(p).length>80000)return false;
 const b=p.page;
 if(b.slug!==slug||!txt(b.display_name,100)||!txt(b.tagline,240)||!txt(b.intro,1000,true)||!https(b.logo_url)||!color(b.primary_color)||!color(b.accent_color)||!txt(b.whatsapp,40,true)||!txt(b.telegram,80,true)||!["show_servers","show_dns","show_novidades"].every(k=>typeof b[k]==="boolean"))return false;
 if(!Array.isArray(p.servers)||p.servers.length>80||(!b.show_servers&&!b.show_dns&&p.servers.length))return false;
 if(p.servers.some(s=>!exact(s,serverFields)||!txt(s.id,64)||!txt(s.name,200)||!txt(s.status,30,true)||!num(s.health)||(s.health!==null&&s.health>100)||!num(s.latency_ms)||!txt(s.last_checked_at,40,true)||!txt(s.dns,200,true)||(!b.show_dns&&s.dns!==null)))return false;
 if(!Array.isArray(p.news)||p.news.length>60||(!b.show_novidades&&p.news.length))return false;
 return p.news.every(n=>exact(n,newsFields)&&txt(n.kind,30)&&txt(n.name,300)&&txt(n.category,120,true)&&txt(n.detected_at,40)&&Number.isFinite(Date.parse(n.detected_at)));
}
export function validateLandingExport(d,now=Date.now()){
 if(!obj(d)||d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!=="public_reseller_landings"||d.page!==0||d.has_more!==false||!Number.isSafeInteger(d.source_time_ms)||Math.abs(now-d.source_time_ms)>30000||!Array.isArray(d.records)||d.records.length>40||d.total_count!==d.records.length)throw Error("landing_export_invalid");
 const keys=new Set();
 for(const r of d.records){
  if(!exact(r,["snapshot_key","payload"])||typeof r.snapshot_key!=="string"||!r.snapshot_key.startsWith("landing:")||keys.has(r.snapshot_key)||!validateLanding(r.payload,r.snapshot_key.slice(8)))throw Error("landing_record_invalid");
  keys.add(r.snapshot_key);
 }
 return d.records;
}
