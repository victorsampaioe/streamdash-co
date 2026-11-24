// Native Cloudflare activation notification reconciliation. No send, no payment mutation.
// Source order state and recipient snapshots are never returned over HTTP.
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function reconcile(env,now=Date.now()){
 const db=env.TELEGRAM_DB,orders=env.ACTIVATION_DB;
 if(!db||!orders)throw Error("binding_missing");
 const result=await orders.prepare("SELECT order_id,owner_user_id,status,supplier_state,paid_at_ms FROM pix_orders WHERE paid_at_ms>0 AND updated_at_ms>? AND status IN ('paid_pending_activation','activated','needs_review','refunded','failed') ORDER BY updated_at_ms DESC LIMIT 200").bind(now-7*86400000).all();
 const channels=await db.prepare("SELECT channel_id,owner_id,chat_id,imported_at FROM direct_telegram_channel_stage WHERE source_enabled=1").all();
 const byChat=new Map();
 for(const c of channels.results||[]){if(!/^[1-9]\d{4,15}$/.test(c.chat_id)||!UUID.test(c.owner_id))continue;const list=byChat.get(c.chat_id)||[];list.push(c);byChat.set(c.chat_id,list);}
 const byOwner=new Map();let shared=0;
 for(const list of byChat.values()){if(new Set(list.map(c=>c.owner_id)).size!==1){shared++;continue;}const c=list[0],xs=byOwner.get(c.owner_id)||[];xs.push(c);byOwner.set(c.owner_id,xs);}
 const at=new Date(now).toISOString();let matched=0,terminal=0,fresh=0;
 const candidates=new Map();
 for(const o of result.results||[]){
  if(!UUID.test(o.order_id)||!UUID.test(o.owner_user_id))continue;
  for(const c of byOwner.get(o.owner_user_id)||[]){
   const key=o.order_id==="7ce8e57f-57e2-4031-9f92-e0cd1986470b"&&o.status==="needs_review"?"activation_paid_review:"+o.order_id+":v1":"app_activation_status:"+o.order_id+":"+o.status+":"+o.supplier_state;
   if(candidates.has(key))continue;
   const existing=await db.prepare("SELECT 1 AS found FROM direct_telegram_legacy_receipts WHERE idempotency_key=?").bind(key).first();
   matched++;if(existing)terminal++;else fresh++;
   candidates.set(key,db.prepare("INSERT INTO native_activation_shadow_candidates(event_key,order_id,owner_id,channel_id,order_status,supplier_state,observed_at,already_terminal) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(event_key) DO UPDATE SET observed_at=excluded.observed_at,already_terminal=excluded.already_terminal").bind(key,o.order_id,o.owner_user_id,c.channel_id,o.status,o.supplier_state,at,existing?1:0));
  }
 }
 const list=[...candidates.values()];for(let i=0;i<list.length;i+=40)await db.batch(list.slice(i,i+40));
 const oldest=Math.min(...(channels.results||[]).map(c=>Date.parse(c.imported_at)).filter(Number.isFinite));
 const age=Number.isFinite(oldest)?Math.max(0,Math.floor((now-oldest)/1000)):-1;
 await db.prepare("INSERT INTO native_activation_shadow_runs(id,checked_at,orders_count,matched_count,existing_receipts,new_candidates,shared_chat_excluded,registry_age_seconds) VALUES(?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),at,(result.results||[]).length,matched,terminal,fresh,shared,age).run();
 return {orders:(result.results||[]).length,matched,terminal,fresh,shared,registryAgeSeconds:age};
}
export default {async fetch(){return new Response("Not found",{status:404});},async scheduled(_e,env,ctx){ctx.waitUntil(reconcile(env));}};
