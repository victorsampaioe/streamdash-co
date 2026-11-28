// Admin purchase alerts: private cron producer, no checkout or payment mutations.
// Reuses the existing single-recipient admin-only dispatch lane. Never enables general production dispatch.
const configKey="admin_purchase_alerts_v1";
const fmt=n=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
const clean=v=>String(v??"").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,100);
const idOk=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
export function message(row,product,event,name){
 const who=clean(name)||"Cliente "+String(row.owner_user_id).slice(-8);
 const status=product==="annual"?"Pagamento confirmado · aguardando solicitação da DNS":product==="tvplus"?(row.status==="delivered"?"Código entregue":row.status==="needs_review"?"Pedido em análise":"Entrega em processamento"):(row.status==="activated"?"Ativação concluída":row.status==="needs_review"||row.status==="failed"?"Ativação em análise":"Ativação em processamento");
 const detail=event==="review"?"⚠️ COMPRA PAGA — NECESSITA CONFERÊNCIA":"💰 NOVA COMPRA — STREAM MONITOR";
 return [detail,"","📱 Produto: "+(product==="annual"?"Ativação anual · 14 aplicativos / 1 DNS":product==="tvplus"?"TV+ Express":clean(row.app_name)||"Ativação de aplicativo"),"👤 Cliente: "+who,"💵 Valor: "+fmt(row.amount_cents),"💳 Pagamento: Pix confirmado"+(row.mp_provider?" · Mercado Pago":" · Asaas"),"📌 "+status,...(product==="annual"?["🔖 Pedido: "+clean(row.order_id),"➡️ Orientar o cliente no suporte sobre a solicitação da DNS."]:[]),"🕒 "+new Date(row.paid_at_ms).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})].join("\n");
}
export function eligible(r,start,now){return r.asaas_environment==="production"&&idOk(r.order_id)&&idOk(r.owner_user_id)&&typeof r.asaas_payment_id==="string"&&!!r.asaas_payment_id&&Number.isSafeInteger(r.amount_cents)&&r.amount_cents>=100&&Number.isSafeInteger(r.paid_at_ms)&&r.paid_at_ms>=start&&r.paid_at_ms<=now&&Number.isSafeInteger(r.updated_at_ms)&&r.updated_at_ms<=now+60000;}
async function one(db,sql,...args){return db.prepare(sql).bind(...args).first()}
async function all(db,sql,...args){const r=await db.prepare(sql).bind(...args).all();if(!r.success||!Array.isArray(r.results))throw Error("read_failed");return r.results}
async function meta(db,key,value){await db.prepare("INSERT INTO service_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key,JSON.stringify(value)).run()}
async function config(env){
 const t=env.TELEGRAM_DB,m=env.MIGRATION_DB;
 const row=await one(t,"SELECT value FROM service_meta WHERE key=?",configKey);
 if(!row)return null;
 const c=JSON.parse(row.value);
 if(c.enabled!==true||!idOk(c.user_id)||!/^\d{5,20}$/.test(c.chat_id)||!Number.isSafeInteger(c.start_ms)||c.start_ms<=0)return null;
 const audit=await one(m,"SELECT count(*) n FROM migration_module_audit WHERE module IN ('auto_shadow_profiles','auto_shadow_roles','auto_shadow_telegram_registry') AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')");
 if(audit?.n!==3)return null;
 const admins=await all(m,"SELECT r.chat_id FROM migration_users_stage u JOIN migration_roles_stage a ON a.user_id=u.user_id AND a.role='admin' JOIN migration_telegram_registry_stage r ON r.owner_id=u.user_id AND r.enabled=1 WHERE u.user_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones x WHERE x.source_table IN ('profiles','auth_users') AND x.source_id=u.user_id)",c.user_id);
 const targets=await all(t,"SELECT chat_id FROM direct_telegram_targets WHERE enabled=1");
 const flag=await one(t,"SELECT value FROM service_meta WHERE key='direct_dispatch_enabled'");
 return admins.length===1&&admins[0].chat_id===c.chat_id&&targets.length===1&&targets[0].chat_id===c.chat_id&&flag?.value==="true"?c:null;
}
async function enqueue(env,c,row,product,event,name,now){
 const key="admin-pilot-purchase-v1:"+product+":"+event+":"+row.order_id;
 const body=message(row,product,event,name);
 const r=await env.TELEGRAM_DB.prepare("INSERT OR IGNORE INTO direct_telegram_outbox(id,idempotency_key,chat_id,body,status,attempts,next_attempt_ms,created_at_ms) SELECT ?,?,?,?,'pending',0,?,? WHERE EXISTS(SELECT 1 FROM direct_telegram_targets WHERE chat_id=? AND enabled=1) AND (SELECT count(*) FROM direct_telegram_targets WHERE enabled=1)=1 AND EXISTS(SELECT 1 FROM service_meta WHERE key=? AND json_extract(value,'$.enabled')=1 AND json_extract(value,'$.chat_id')=?)").bind(crypto.randomUUID(),key,c.chat_id,body,now,now,c.chat_id,configKey,c.chat_id).run();
 if(!r.success)throw Error("enqueue_failed");
 if(r.meta?.changes===1)return 1;
 const existing=await one(env.TELEGRAM_DB,"SELECT 1 ok FROM direct_telegram_outbox WHERE idempotency_key=? AND chat_id=?",key,c.chat_id);
 if(!existing)throw Error("recipient_changed");
 return 0;
}
async function scan(env,c,product,event,now){
 const t=env.TELEGRAM_DB,db=product==="tvplus"?env.TVPLUS_DB:env.PAYMENTS_DB;
 const cursorKey="admin_purchase_cursor_v1:"+product+":"+event;
 const cursorRow=await one(t,"SELECT value FROM service_meta WHERE key=?",cursorKey);
 const cursor=cursorRow?JSON.parse(cursorRow.value):{ms:c.start_ms-1,id:""};
 const col=event==="review"?"updated_at_ms":"paid_at_ms";
 const table=product==="tvplus"?"tvplus_orders":"pix_orders";
 // Keyset pagination; the payment timestamp is set by the verified payment path.
 const statuses=event==="review"?" AND status IN ('needs_review','failed')":" AND status IN ('confirmed','received','paid_pending_activation','activated','paid','fulfilling','delivered','needs_review','failed')";
 const sql="SELECT order_id,owner_user_id,amount_cents,status,paid_at_ms,updated_at_ms,asaas_environment,asaas_payment_id"+(product==="tvplus"?"":",app_id")+" FROM "+table+" WHERE asaas_environment='production' AND asaas_payment_id IS NOT NULL AND paid_at_ms>=?"+statuses+" AND ("+col+">? OR ("+col+"=? AND order_id>?)) AND "+col+"<=? ORDER BY "+col+",order_id LIMIT 100";
 let sent=0,last=cursor;
 const rows=await all(db,sql,c.start_ms,cursor.ms,cursor.ms,cursor.id,now);
 for(const r of rows){
  if(!eligible(r,c.start_ms,now))throw Error("invalid_paid_order");
  if(product!=="tvplus"){const app=await one(env.APP_DB,"SELECT name FROM app_catalog WHERE app_id=?",r.app_id);r.app_name=app?.name;}
  const profile=await one(env.MIGRATION_DB,"SELECT display_name,username FROM migration_users_stage WHERE user_id=?",r.owner_user_id);
  sent+=await enqueue(env,c,r,product,event,profile?.display_name||profile?.username,now);
  last={ms:r[col],id:r.order_id};
 }
 if(rows.length)await meta(t,cursorKey,last);
 return sent;
}
// Independent annual purchase ledger; gracefully skip until the annual feature is deployed.
async function scanAnnual(env,c,now){
 const t=env.TELEGRAM_DB,db=env.PAYMENTS_DB;
 const table=await one(db,"SELECT name FROM sqlite_master WHERE type='table' AND name='annual_dns_orders'");
 if(!table)return 0;
 const cursorKey="admin_purchase_cursor_v1:annual:paid";
 const saved=await one(t,"SELECT value FROM service_meta WHERE key=?",cursorKey);
 const cursor=saved?JSON.parse(saved.value):{ms:c.start_ms-1,id:""};
 const rows=await all(db,"SELECT order_id,owner_user_id,amount_cents,status,paid_at_ms,updated_at_ms,asaas_payment_id,merchant_fingerprint FROM annual_dns_orders WHERE status='paid' AND amount_cents=15000 AND asaas_payment_id IS NOT NULL AND paid_at_ms>=? AND (paid_at_ms>? OR (paid_at_ms=? AND order_id>?)) AND paid_at_ms<=? ORDER BY paid_at_ms,order_id LIMIT 100",c.start_ms,cursor.ms,cursor.ms,cursor.id,now);
 let sent=0,last=cursor;
 for(const r of rows){
  // The annual checkout only allows the production Asaas account. The status
  // and payment ID are written exclusively by the authenticated reconciliation.
  if(!/^[a-f0-9]{24}$/.test(r.merchant_fingerprint||"")||!/^pay_[a-zA-Z0-9_-]+$/.test(r.asaas_payment_id||"")||!eligible({...r,asaas_environment:"production"},c.start_ms,now))throw Error("invalid_annual_paid_order");
  const profile=await one(env.MIGRATION_DB,"SELECT display_name,username FROM migration_users_stage WHERE user_id=?",r.owner_user_id);
  sent+=await enqueue(env,c,r,"annual","paid",profile?.display_name||profile?.username,now);
  last={ms:r.paid_at_ms,id:r.order_id};
 }
 if(rows.length)await meta(t,cursorKey,last);
 return sent;
}
async function scanMp(env,c,product,now){
 const db=product==="tvplus"?env.TVPLUS_DB:env.PAYMENTS_DB;
 if(!await one(db,"SELECT name FROM sqlite_master WHERE type='table' AND name='mp_fallback_orders'"))return 0;
 const table=product==="annual"?"annual_dns_orders":product==="tvplus"?"tvplus_orders":"pix_orders";
 const cursorKey="admin_purchase_cursor_v1:mp:"+product+":paid",saved=await one(env.TELEGRAM_DB,"SELECT value FROM service_meta WHERE key=?",cursorKey);
 const cursor=saved?JSON.parse(saved.value):{ms:c.start_ms-1,id:""};
 const rows=await all(db,"SELECT p.order_id,p.owner_user_id,p.amount_cents,p.status,p.paid_at_ms,p.updated_at_ms,m.payment_id,m.collector_id"+(product==="activation"?",p.app_id":"")+" FROM "+table+" p JOIN mp_fallback_orders m ON m.order_id=p.order_id AND m.product=? WHERE m.state='paid' AND m.payment_id IS NOT NULL AND p.paid_at_ms>=? AND (p.paid_at_ms>? OR (p.paid_at_ms=? AND p.order_id>?)) AND p.paid_at_ms<=? ORDER BY p.paid_at_ms,p.order_id LIMIT 100",product,c.start_ms,cursor.ms,cursor.ms,cursor.id,now);
 let sent=0,last=cursor;
 for(const r of rows){
  if(r.collector_id!=="1723451119"||!/^\d{1,25}$/.test(r.payment_id)||!eligible({...r,asaas_environment:"production",asaas_payment_id:r.payment_id},c.start_ms,now)||(product==="annual"&&r.amount_cents!==15000))throw Error("invalid_mp_paid_order");
  if(product==="activation"){const app=await one(env.APP_DB,"SELECT name FROM app_catalog WHERE app_id=?",r.app_id);r.app_name=app?.name;}
  const profile=await one(env.MIGRATION_DB,"SELECT display_name,username FROM migration_users_stage WHERE user_id=?",r.owner_user_id);
  sent+=await enqueue(env,c,{...r,mp_provider:true},product,"paid",profile?.display_name||profile?.username,now);
  last={ms:r.paid_at_ms,id:r.order_id};
 }
 if(rows.length)await meta(env.TELEGRAM_DB,cursorKey,last);
 return sent;
}
export async function run(env,now=Date.now()){
 const c=await config(env);
 if(!c){await meta(env.TELEGRAM_DB,"admin_purchase_last_tick_v1",{at:new Date(now).toISOString(),status:"blocked"});return;}
 let enqueued=0;
 for(const product of ["activation","tvplus"])for(const event of ["paid","review"])enqueued+=await scan(env,c,product,event,now);
 enqueued+=await scanAnnual(env,c,now);
 for(const product of ['annual','activation','tvplus'])enqueued+=await scanMp(env,c,product,now);
 await meta(env.TELEGRAM_DB,"admin_purchase_last_tick_v1",{at:new Date(now).toISOString(),status:"completed",enqueued});
}
export default {async fetch(){return new Response("Not found",{status:404,headers:{"cache-control":"no-store"}})},async scheduled(_e,env,ctx){ctx.waitUntil(run(env).catch(async()=>{await meta(env.TELEGRAM_DB,"admin_purchase_last_tick_v1",{at:new Date().toISOString(),status:"error"})}))}};
