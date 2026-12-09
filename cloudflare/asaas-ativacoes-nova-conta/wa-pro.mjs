// WhatsApp IA PRO (additional monthly subscription): Pix Asaas, same static-QR
// pattern as the annual product. This module only SELLS and CONFIRMS payment.
// The channel is provisioned by the separate WhatsApp PRO worker, which reads
// paid orders from this database and never acts on unpaid/expired/cancelled ones.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const DEFAULTS={sales_enabled:"false",price_cents:"9990",promo_cents:"8990",promo_slots:"10"};
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json;charset=utf-8","cache-control":"private,no-store"}});}
async function merchant(db){const r=await db.prepare("SELECT value FROM merchant_config WHERE key='merchant_fingerprint'").first();return /^[a-f0-9]{24}$/.test(r?.value||"")?r.value:null;}
export async function waProConfig(db){
 const rows=(await db.prepare("SELECT key,value FROM wa_pro_config").all()).results||[];
 const c={...DEFAULTS,...Object.fromEntries(rows.map(r=>[r.key,r.value]))};
 const price=Math.max(100,Number(c.price_cents)||9990),promo=Math.max(100,Number(c.promo_cents)||price),slots=Math.max(0,Number(c.promo_slots)||0);
 const used=(await db.prepare("SELECT count(DISTINCT owner_user_id) n FROM wa_pro_orders WHERE paid_at_ms IS NOT NULL").first())?.n||0;
 return {salesEnabled:c.sales_enabled==="true",priceCents:price,promoCents:promo,promoSlots:slots,promoUsed:Number(used),promoLeft:Math.max(0,slots-Number(used))};
}
/** Promo applies to owners who have never paid before while slots remain. */
async function priceFor(db,owner,cfg){
 const paidBefore=await db.prepare("SELECT 1 x FROM wa_pro_orders WHERE owner_user_id=? AND paid_at_ms IS NOT NULL LIMIT 1").bind(owner).first();
 return !paidBefore&&cfg.promoLeft>0&&cfg.promoCents<cfg.priceCents?{cents:cfg.promoCents,promo:true}:{cents:cfg.priceCents,promo:false};
}
function summary(row){return {orderId:row.order_id,amountCents:row.amount_cents,promo:!!row.promo,status:row.status,createdAt:row.created_at_ms,paidAt:row.paid_at_ms,expiresAt:row.expires_at,pix:row.status==="awaiting_payment"?row.pix_payload:null,qrImage:row.status==="awaiting_payment"?row.pix_image:null};}
async function create(env,owner,input,deps,admin){
 const db=env.NEW_ASAAS_DB;
 if(!UUID.test(input?.requestId||"")||input?.acknowledged!==true)return reply({error:"Confirme que é uma assinatura adicional mensal."},400);
 const old=await db.prepare("SELECT * FROM wa_pro_orders WHERE owner_user_id=? AND request_id=?").bind(owner,input.requestId).first();
 if(old)return reply(summary(old));
 // A stale QR is checked against the gateway before it may be expired (a late payment must never be lost).
 const stale=await db.prepare("SELECT order_id FROM wa_pro_orders WHERE owner_user_id=? AND status='awaiting_payment' AND expires_at<?").bind(owner,new Date(Date.now()-10*60000).toISOString()).all();
 for(const r of stale.results||[]){await reconcileWaPro(env,r.order_id,deps).catch(()=>{});}
 await db.prepare("UPDATE wa_pro_orders SET status='expired',updated_at_ms=? WHERE owner_user_id=? AND status='awaiting_payment' AND expires_at<?").bind(Date.now(),owner,new Date(Date.now()-10*60000).toISOString()).run();
 const pending=await db.prepare("SELECT * FROM wa_pro_orders WHERE owner_user_id=? AND status IN('creating','awaiting_payment','needs_review')").bind(owner).first();
 if(pending)return reply(summary(pending));
 const cfg=await waProConfig(db);
 if(!cfg.salesEnabled&&!admin)return reply({error:"Contratação ainda não liberada. Nenhuma cobrança foi criada."},503);
 if(!await deps.merchantReady(env,false)||!deps.asaasHost(env)?.startsWith("https://api.asaas.com/"))return reply({error:"Pix temporariamente indisponível. Nenhuma cobrança foi criada."},503);
 const fp=await merchant(db);if(!fp)return reply({error:"Recebedor não verificado."},503);
 let keyData;
 try{keyData=await deps.paymentCall("/pix/addressKeys?status=ACTIVE&limit=100");}
 catch{return reply({error:"Não foi possível consultar a chave Pix. Nenhuma cobrança foi criada.",charged:false},503);}
 const key=(Array.isArray(keyData?.data)?keyData.data:[]).find(k=>k?.status==="ACTIVE"&&typeof(k.key||k.addressKey)==="string"&&String(k.key||k.addressKey).length>=5);
 if(!key)return reply({error:"Chave Pix indisponível."},503);
 const {cents,promo}=await priceFor(db,owner,cfg);
 const id=crypto.randomUUID(),now=Date.now();
 const inserted=await db.prepare("INSERT OR IGNORE INTO wa_pro_orders(order_id,owner_user_id,request_id,amount_cents,promo,merchant_fingerprint,status,created_at_ms,updated_at_ms) VALUES(?,?,?,?,?,?,'creating',?,?)").bind(id,owner,input.requestId,cents,promo?1:0,fp,now,now).run();
 if(!inserted.meta?.changes)return reply({error:"Já existe pedido em andamento."},409);
 try{
  const q=await deps.paymentCall("/pix/qrCodes/static",{method:"POST",body:{addressKey:key.key||key.addressKey,description:"WhatsApp IA PRO - Stream Monitor (30 dias)",value:cents/100,format:"ALL",expirationSeconds:1800,allowsMultiplePayments:false,externalReference:id}});
  if(typeof q?.id!=="string"||q.id.length<8||q.id.length>120||typeof q.payload!=="string"||q.payload.length<40||q.payload.length>4096)throw Error("invalid_qr");
  const image=typeof q.encodedImage==="string"&&q.encodedImage.length<50000?q.encodedImage:null;
  const saved=await db.prepare("UPDATE wa_pro_orders SET status='awaiting_payment',static_qr_id=?,pix_payload=?,pix_image=?,expires_at=?,updated_at_ms=? WHERE order_id=? AND status='creating'").bind(q.id,q.payload,image,new Date(Date.now()+1800000).toISOString(),Date.now(),id).run();
  if(!saved.meta?.changes)throw Error("unexpected_state");
  return reply(summary(await db.prepare("SELECT * FROM wa_pro_orders WHERE order_id=?").bind(id).first()),201);
 }catch{
  await db.prepare("UPDATE wa_pro_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status='creating'").bind(Date.now(),id).run().catch(()=>{});
  return reply({error:"Pedido em análise. Não gere outro Pix; fale com o suporte.",orderId:id},503);
 }
}
function matchesPayment(p,row){return typeof p?.id==="string"&&/^pay_[a-zA-Z0-9_-]+$/.test(p.id)&&p.pixQrCodeId===row.static_qr_id&&p.billingType==="PIX"&&Number.isFinite(Number(p.value))&&Math.round(Number(p.value)*100)===row.amount_cents&&(!p.externalReference||p.externalReference===row.order_id);}
export async function reconcileWaPro(env,id,deps){
 const db=env.NEW_ASAAS_DB;let row=await db.prepare("SELECT * FROM wa_pro_orders WHERE order_id=?").bind(id).first();
 if(!row||!["awaiting_payment","expired"].includes(row.status)||!row.static_qr_id||await merchant(db)!==row.merchant_fingerprint)return;
 const now=Date.now();const claim=await db.prepare("UPDATE wa_pro_orders SET last_check_at_ms=? WHERE order_id=? AND (last_check_at_ms IS NULL OR last_check_at_ms<?)").bind(now,id,now-15000).run();if(!claim.meta?.changes)return;
 if(!row.asaas_payment_id){
  const list=await deps.paymentCall("/payments?pixQrCodeId="+encodeURIComponent(row.static_qr_id)+"&limit=10");
  const matches=(Array.isArray(list?.data)?list.data:[]).filter(p=>matchesPayment(p,row));
  if(matches.length!==1){if(matches.length>1)await db.prepare("UPDATE wa_pro_orders SET status='needs_review' WHERE order_id=? AND status IN('awaiting_payment','expired')").bind(id).run();return;}
  await db.prepare("UPDATE wa_pro_orders SET asaas_payment_id=? WHERE order_id=? AND asaas_payment_id IS NULL AND status IN('awaiting_payment','expired')").bind(matches[0].id,id).run();
  row=await db.prepare("SELECT * FROM wa_pro_orders WHERE order_id=?").bind(id).first();
 }
 const p=await deps.paymentCall("/payments/"+encodeURIComponent(row.asaas_payment_id));
 if(p?.id!==row.asaas_payment_id||!matchesPayment(p,row)){await db.prepare("UPDATE wa_pro_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status IN('awaiting_payment','expired')").bind(Date.now(),id).run();return;}
 if(["REFUNDED","CHARGEBACK_REQUESTED","CHARGEBACK_DISPUTE"].includes(p.status)){
  await db.prepare("UPDATE wa_pro_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status IN('awaiting_payment','expired','paid')").bind(Date.now(),id).run();return;
 }
 if(!["CONFIRMED","RECEIVED"].includes(p.status))return;
 // Only this transition marks the order paid; provisioning reads paid_at_ms + status='paid'.
 await db.prepare("UPDATE wa_pro_orders SET status='paid',paid_at_ms=COALESCE(paid_at_ms,?),updated_at_ms=? WHERE order_id=? AND status IN('awaiting_payment','expired')").bind(Date.now(),Date.now(),id).run();
}
export async function waProApi(request,env,ctx,deps){
 const path=new URL(request.url).pathname,db=env.NEW_ASAAS_DB;
 if(!db)return reply({error:"Indisponível."},503);
 let owner;try{owner=await deps.authenticatedOwner(request);}catch{return reply({error:"Não foi possível validar sua sessão.",charged:false},503);}
 if(!owner)return reply({error:"Entre na sua conta."},401);
 let admin=false;try{admin=await deps.isAuthorizedAdmin(request,owner);}catch{}
 const entitled=async()=>admin||deps.hasPaidAppEntitlement(request,owner);
 if(request.method==="GET"&&path==="/v1/wapro/ready"){
  let allowed;try{allowed=await entitled();}catch{return reply({error:"Não foi possível verificar sua assinatura."},503);}
  const cfg=await waProConfig(db);const p=await priceFor(db,owner,cfg);
  return reply({salesEnabled:cfg.salesEnabled,adminPreview:admin&&!cfg.salesEnabled,entitled:allowed,priceCents:cfg.priceCents,promoCents:cfg.promoCents,promoLeft:cfg.promoLeft,amountCents:p.cents,promo:p.promo});
 }
 if(request.method==="POST"&&path==="/v1/wapro/create"){
  let allowed;try{allowed=await entitled();}catch{return reply({error:"Não foi possível verificar sua assinatura. Nenhuma cobrança foi criada.",charged:false},503);}
  if(!allowed)return reply({error:"Exclusivo para assinantes e revendedores ativos do Stream Monitor."},403);
  if(Number(request.headers.get("content-length")||0)>1024)return reply({error:"Pedido inválido."},413);
  const raw=await request.text();if(raw.length>1024)return reply({error:"Pedido inválido."},413);
  let input;try{input=JSON.parse(raw)}catch{return reply({error:"Pedido inválido."},400)}
  return await create(env,owner,input,deps,admin);
 }
 if(request.method==="GET"&&path==="/v1/wapro/orders"){
  const result=await db.prepare("SELECT * FROM wa_pro_orders WHERE owner_user_id=? ORDER BY created_at_ms DESC LIMIT 25").bind(owner).all();
  return reply({items:(result.results||[]).map(summary)});
 }
 if(request.method==="GET"&&path==="/v1/wapro/status"){
  const id=new URL(request.url).searchParams.get("orderId");if(!UUID.test(id||""))return reply({error:"Pedido inválido."},400);
  const row=await db.prepare("SELECT * FROM wa_pro_orders WHERE order_id=? AND owner_user_id=?").bind(id,owner).first();if(!row)return reply({error:"Pedido não encontrado."},404);
  if(row.status==="awaiting_payment"||row.status==="expired")await reconcileWaPro(env,id,deps).catch(()=>{});
  return reply(summary(await db.prepare("SELECT * FROM wa_pro_orders WHERE order_id=? AND owner_user_id=?").bind(id,owner).first()));
 }
 return reply({error:"Não encontrado."},404);
}
export async function waProScheduled(env,ctx,deps){
 if(!env.NEW_ASAAS_DB)return;
 const rows=await env.NEW_ASAAS_DB.prepare("SELECT order_id FROM wa_pro_orders WHERE static_qr_id IS NOT NULL AND (status='awaiting_payment' OR (status='expired' AND updated_at_ms>?)) ORDER BY COALESCE(last_check_at_ms,0) LIMIT 10").bind(Date.now()-86400000).all();
 await Promise.allSettled((rows.results||[]).map(row=>reconcileWaPro(env,row.order_id,deps)));
}
