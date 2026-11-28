import {asaasUnavailable} from "./mp-fallback.mjs";
const EXPECTED="1723451119";
async function flags(env){
 const q=await env.NEW_ASAAS_DB.prepare("SELECT key,value FROM merchant_config WHERE key IN ('merchant_authorized','merchant_verified','payment_creation_enabled','activation_auto_delivery_enabled','environment','provider_account_http_status','merchant_fingerprint')").all();
 const f=Object.fromEntries((q.results||[]).map(r=>[r.key,r.value]));
 return {allowed:env.MP_FALLBACK_ENABLED==="true"&&!!env.MP_FALLBACK&&f.merchant_authorized==="true"&&f.merchant_verified==="true"&&f.payment_creation_enabled==="true"&&f.activation_auto_delivery_enabled==="true"&&f.environment==="production"&&/^[a-f0-9]{24}$/.test(f.merchant_fingerprint||""),outage:/^(401|429|5\d\d)$/.test(f.provider_account_http_status||"")};
}
export async function fallbackReady(env){const f=await flags(env);return f.allowed&&f.outage;}
export async function probeMpFallback(env){
 let ready=false;
 try{const f=await flags(env);ready=f.allowed&&f.outage&&await env.MP_FALLBACK.collector()===EXPECTED;}catch{}
 // A short-lived readiness signal for the separate public app catalog.
 await env.NEW_ASAAS_DB.prepare("INSERT INTO merchant_config(key,value,updated_at_ms) VALUES('mp_fallback_ready_until_ms',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms").bind(String(ready?Date.now()+180000:0),Date.now()).run();
 return ready;
}
export async function selectRail(env,asaasReady,paymentCall,email){
 const f=await flags(env);
 if(asaasReady){
  try{
   const keys=await paymentCall("/pix/addressKeys?status=ACTIVE&limit=100");
   const selected=(Array.isArray(keys?.data)?keys.data:[]).find(x=>x?.status==="ACTIVE"&&typeof(x.key||x.addressKey)==="string"&&String(x.key||x.addressKey).length>=5);
   return selected?{key:selected.key||selected.addressKey}:null;
  }catch(e){if(!f.allowed||!asaasUnavailable(e))return null;}
 }else if(!f.allowed||!f.outage)return null;
 // No POST to Asaas has occurred. Never switch after a charge attempt.
 if(typeof email!=="string"||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
 try{const collector=await env.MP_FALLBACK.collector();return collector===EXPECTED?{collector,email}:null;}catch{return null;}
}
export async function createMpOrder(env,db,product,orderId,amountCents,rail,save){
 const now=Date.now();
 await db.prepare("INSERT INTO mp_fallback_orders(order_id,product,collector_id,state,created_at_ms,updated_at_ms) VALUES(?,?,?,'creating',?,?)").bind(orderId,product,rail.collector,now,now).run();
 try{
  const charge=await env.MP_FALLBACK.create({product,orderId,amountCents,email:rail.email,collectorId:rail.collector});
  const saved=await db.batch([db.prepare("UPDATE mp_fallback_orders SET payment_id=?,state='pending',updated_at_ms=? WHERE order_id=? AND state='creating'").bind(charge.paymentId,Date.now(),orderId),save(charge)]);
  if(saved.some(x=>x.meta?.changes!==1))throw Error('mp_order_save_uncertain');
  return charge;
 }catch(e){await db.prepare("UPDATE mp_fallback_orders SET state='unknown',updated_at_ms=? WHERE order_id=? AND state='creating'").bind(Date.now(),orderId).run().catch(()=>{});throw e;}
}
export async function mpLink(db,product,id){return db.prepare("SELECT * FROM mp_fallback_orders WHERE order_id=? AND product=?").bind(id,product).first();}
export async function verifyMpOrder(env,db,product,row,link){
 if(!link.payment_id||link.collector_id!==EXPECTED||!env.MP_FALLBACK)return null;
 const v=await env.MP_FALLBACK.verify({product,orderId:row.order_id,amountCents:row.amount_cents,collectorId:link.collector_id,paymentId:link.payment_id});
 if(v.paid)await db.prepare("UPDATE mp_fallback_orders SET state='paid',updated_at_ms=? WHERE order_id=? AND state IN('pending','paid')").bind(Date.now(),row.order_id).run();
 else if(v.refunded)await db.prepare("UPDATE mp_fallback_orders SET state='refunded',updated_at_ms=? WHERE order_id=?").bind(Date.now(),row.order_id).run();
 return v;
}
