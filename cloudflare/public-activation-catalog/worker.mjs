// Public sale catalogue only. No customer, wholesale, supplier or activation operations.
const headers={"cache-control":"no-store","x-content-type-options":"nosniff","access-control-allow-origin":"*"};
const reply=(v,status=200)=>Response.json(v,{status,headers});
function logo(value){try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null}catch{return null}}
export default {async fetch(request,env){
 const u=new URL(request.url);
 if(!["streammonitor.site","www.streammonitor.site","staging.streammonitor.site"].includes(u.hostname)||u.pathname!=="/api/public/activation-catalog")return reply({error:"not_found"},404);
 if(request.method!=="GET")return reply({error:"method_not_allowed"},405);
 if(u.search)return reply({error:"invalid_request"},400);
 try{
 const r=await env.APP_DB.prepare("SELECT name,module,COALESCE(custom_logo_url,logo_url) AS logo_url,sale_price_cents FROM app_catalog WHERE is_active=1 AND sale_price_cents>=100 ORDER BY name,app_id LIMIT 301").all();
 if(!r.success||!Array.isArray(r.results)||r.results.length>300||r.results.some(x=>typeof x.name!=="string"||!x.name.trim()||!Number.isSafeInteger(x.sale_price_cents)||x.sale_price_cents<100))return reply({error:"catalog_unavailable"},503);
 return reply({items:r.results.map(x=>({name:x.name,module:typeof x.module==="string"?x.module:null,logoUrl:logo(x.logo_url),priceCents:x.sale_price_cents}))});
 }catch{return reply({error:"catalog_unavailable"},503)}
}};
