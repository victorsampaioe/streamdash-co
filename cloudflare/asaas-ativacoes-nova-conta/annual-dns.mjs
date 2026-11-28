import {fallbackReady,selectRail,createMpOrder,mpLink,verifyMpOrder} from "./mp-contingency.mjs";
// Annual product: Pix Asaas, manual fulfillment through the official support team.
const PRICE=15000,PER_ACTIVE=200,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SUPPORT="https://t.me/StreamMonitorOfc";
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json;charset=utf-8","cache-control":"private,no-store"}});}
async function merchant(db){const r=await db.prepare("SELECT value FROM merchant_config WHERE key='merchant_fingerprint'").first();return /^[a-f0-9]{24}$/.test(r?.value||"")?r.value:null;}
function summary(row){return {orderId:row.order_id,amountCents:row.amount_cents,monthlyPerActiveCents:row.monthly_per_active_cents,status:row.status,createdAt:row.created_at_ms,paidAt:row.paid_at_ms,expiresAt:row.expires_at,pix:row.status==="awaiting_payment"?row.pix_payload:null,qrImage:row.status==="awaiting_payment"?row.pix_image:null,supportUrl:row.status==="paid"?SUPPORT:null};}
async function create(env,userId,input,deps,email){
 const db=env.NEW_ASAAS_DB;
 if(!UUID.test(input?.requestId||"")||input?.acknowledged!==true)return reply({error:"Confirme o preço anual e a mensalidade por cliente ativo."},400);
 const old=await db.prepare("SELECT * FROM annual_dns_orders WHERE owner_user_id=? AND request_id=?").bind(userId,input.requestId).first();
 if(old)return reply(summary(old));
 const pending=await db.prepare("SELECT * FROM annual_dns_orders WHERE owner_user_id=? AND status IN('creating','awaiting_payment','needs_review')").bind(userId).first();
 if(pending)return reply(summary(pending));
 if(env.ANNUAL_DNS_CHECKOUT_ENABLED!=="true")return reply({error:"Venda anual em preparação.",charged:false},503);
 const fp=await merchant(db);if(!fp)return reply({error:"Recebedor não verificado.",charged:false},503);
 const rail=await selectRail(env,deps.asaasHost(env)?.startsWith("https://api.asaas.com/")&&await deps.merchantReady(env,false),deps.paymentCall,email);
 if(!rail)return reply({error:"Não foi possível emitir o Pix. Nenhuma cobrança foi criada. Tente novamente.",charged:false},503);
 const id=crypto.randomUUID(),now=Date.now();
 let inserted;
 try{inserted=await db.prepare("INSERT OR IGNORE INTO annual_dns_orders(order_id,owner_user_id,request_id,amount_cents,monthly_per_active_cents,merchant_fingerprint,status,created_at_ms,updated_at_ms) VALUES(?,?,?,?,?,?,'creating',?,?)").bind(id,userId,input.requestId,PRICE,PER_ACTIVE,fp,now,now).run();}catch(e){console.warn("[annual] reservation",String(e?.name||"Error"));return reply({error:"Não foi possível registrar o pedido anual. Nenhum Pix foi solicitado ao Asaas.",code:"annual_reservation_failed",charged:false},503);}
 if(!inserted.meta?.changes)return reply({error:"Já existe pedido em andamento. Consulte o histórico."},409);
 try{
  if(rail.collector){
   await createMpOrder(env,db,"annual",id,PRICE,rail,charge=>db.prepare("UPDATE annual_dns_orders SET status='awaiting_payment',pix_payload=?,pix_image=?,expires_at=?,updated_at_ms=? WHERE order_id=? AND status='creating'").bind(charge.payload,charge.image,charge.expiresAt,Date.now(),id));
   return reply(summary(await db.prepare("SELECT * FROM annual_dns_orders WHERE order_id=?").bind(id).first()),201);
  }
  const q=await deps.paymentCall("/pix/qrCodes/static",{method:"POST",body:{addressKey:rail.key,description:"Licença anual DNS Stream Monitor",value:PRICE/100,format:"ALL",expirationSeconds:1800,allowsMultiplePayments:false,externalReference:id}});
  if(typeof q?.id!=="string"||q.id.length<8||q.id.length>120||typeof q.payload!=="string"||q.payload.length<40||q.payload.length>4096)throw Error("invalid_qr");
  const image=typeof q.encodedImage==="string"&&q.encodedImage.length<50000?q.encodedImage:null;
  const saved=await db.prepare("UPDATE annual_dns_orders SET status='awaiting_payment',static_qr_id=?,pix_payload=?,pix_image=?,expires_at=?,updated_at_ms=? WHERE order_id=? AND status='creating'").bind(q.id,q.payload,image,new Date(Date.now()+1800000).toISOString(),Date.now(),id).run();
  if(!saved.meta?.changes)throw Error("unexpected_state");
  return reply(summary(await db.prepare("SELECT * FROM annual_dns_orders WHERE order_id=?").bind(id).first()),201);
 }catch{
  await db.prepare("UPDATE annual_dns_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status='creating'").bind(Date.now(),id).run().catch(()=>{});
  return reply({error:"Pedido em análise. Não gere outro Pix; consulte o suporte.",orderId:id},503);
 }
}
function matchesPayment(p,row){return typeof p?.id==="string"&&/^pay_[a-zA-Z0-9_-]+$/.test(p.id)&&p.pixQrCodeId===row.static_qr_id&&p.billingType==="PIX"&&Number.isFinite(Number(p.value))&&Math.round(Number(p.value)*100)===PRICE&&(!p.externalReference||p.externalReference===row.order_id);}
export async function reconcileAnnual(env,id,deps){
 const db=env.NEW_ASAAS_DB;let row=await db.prepare("SELECT * FROM annual_dns_orders WHERE order_id=?").bind(id).first();
 if(!row||!["awaiting_payment","paid"].includes(row.status))return;
 const mp=await mpLink(db,"annual",id);
 if(!mp&&(!row.static_qr_id||await merchant(db)!==row.merchant_fingerprint))return;
 const now=Date.now();const claim=await db.prepare("UPDATE annual_dns_orders SET last_check_at_ms=? WHERE order_id=? AND (last_check_at_ms IS NULL OR last_check_at_ms<?)").bind(now,id,now-15000).run();if(!claim.meta?.changes)return;
 if(mp){
  const v=await verifyMpOrder(env,db,"annual",row,mp);
  if(v?.paid)await db.prepare("UPDATE annual_dns_orders SET status='paid',paid_at_ms=COALESCE(paid_at_ms,?),updated_at_ms=? WHERE order_id=? AND status='awaiting_payment'").bind(now,now,id).run();
  else if(v?.refunded)await db.prepare("UPDATE annual_dns_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status IN('awaiting_payment','paid')").bind(now,id).run();
  return;
 }
 if(!row.asaas_payment_id){
  const list=await deps.paymentCall("/payments?pixQrCodeId="+encodeURIComponent(row.static_qr_id)+"&limit=10");
  const matches=(Array.isArray(list?.data)?list.data:[]).filter(p=>matchesPayment(p,row));
  if(matches.length!==1){if(matches.length>1)await db.prepare("UPDATE annual_dns_orders SET status='needs_review' WHERE order_id=? AND status='awaiting_payment'").bind(id).run();return;}
  await db.prepare("UPDATE annual_dns_orders SET asaas_payment_id=? WHERE order_id=? AND asaas_payment_id IS NULL AND status='awaiting_payment'").bind(matches[0].id,id).run();
  row=await db.prepare("SELECT * FROM annual_dns_orders WHERE order_id=?").bind(id).first();
 }
 const p=await deps.paymentCall("/payments/"+encodeURIComponent(row.asaas_payment_id));
 if(p?.id!==row.asaas_payment_id||!matchesPayment(p,row)){await db.prepare("UPDATE annual_dns_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status='awaiting_payment'").bind(Date.now(),id).run();return;}
 if(["REFUNDED","CHARGEBACK_REQUESTED","CHARGEBACK_DISPUTE"].includes(p.status)){
  await db.prepare("UPDATE annual_dns_orders SET status='needs_review',updated_at_ms=? WHERE order_id=? AND status IN('awaiting_payment','paid')").bind(Date.now(),id).run();return;
 }
 if(!["CONFIRMED","RECEIVED"].includes(p.status))return;
 await db.prepare("UPDATE annual_dns_orders SET status='paid',paid_at_ms=COALESCE(paid_at_ms,?),updated_at_ms=? WHERE order_id=? AND status='awaiting_payment'").bind(Date.now(),Date.now(),id).run();
 // No automatic DNS assignment or code creation. The paid order is handed to support.
}
export async function annualApi(request,env,ctx,deps){
 const path=new URL(request.url).pathname,db=env.NEW_ASAAS_DB;
 if(!db)return reply({error:"Indisponível."},503);
 let owner,account;try{account=await deps.authenticatedAccount(request);owner=account?.id;}catch{return reply({error:"Não foi possível validar sua sessão. Atualize a página e tente novamente.",code:"annual_auth_unavailable",charged:false},503);}
 if(!owner)return reply({error:"Entre na sua conta."},401);
 const entitled=async()=>{if(await deps.isAuthorizedAdmin(request,owner))return true;return deps.hasPaidAppEntitlement(request,owner);};
 if(request.method==="GET"&&path==="/v1/annual/ready"){
  let allowed;try{allowed=await entitled();}catch{return reply({error:"Não foi possível verificar sua assinatura.",code:"annual_entitlement_unavailable"},503);}
  return reply({ready:allowed&&env.ANNUAL_DNS_CHECKOUT_ENABLED==="true"&&!!(await merchant(db))&&((deps.asaasHost(env)?.startsWith("https://api.asaas.com/")&&await deps.merchantReady(env,false))||await fallbackReady(env)),entitled:allowed,amountCents:PRICE,monthlyPerActiveCents:PER_ACTIVE});
 }
 if(request.method==="POST"&&path==="/v1/annual/create"){
  let allowed;try{allowed=await entitled();}catch{return reply({error:"Não foi possível verificar sua assinatura. Nenhuma cobrança foi criada.",code:"annual_entitlement_unavailable",charged:false},503);}if(!allowed)return reply({error:"Exclusivo para assinantes ativos."},403);
  if(Number(request.headers.get("content-length")||0)>1024)return reply({error:"Pedido inválido."},413);
  const raw=await request.text();if(raw.length>1024)return reply({error:"Pedido inválido."},413);
  let input;try{input=JSON.parse(raw)}catch{return reply({error:"Pedido inválido."},400)}
  return await create(env,owner,input,deps,account.email);
 }
 if(request.method==="GET"&&path==="/v1/annual/orders"){
  const result=await db.prepare("SELECT * FROM annual_dns_orders WHERE owner_user_id=? ORDER BY created_at_ms DESC LIMIT 25").bind(owner).all();
  return reply({items:(result.results||[]).map(summary)});
 }
 if(request.method==="GET"&&path==="/v1/annual/status"){
  const id=new URL(request.url).searchParams.get("orderId");if(!UUID.test(id||""))return reply({error:"Pedido inválido."},400);
  const row=await db.prepare("SELECT * FROM annual_dns_orders WHERE order_id=? AND owner_user_id=?").bind(id,owner).first();if(!row)return reply({error:"Pedido não encontrado."},404);
  if(row.status==="awaiting_payment"||row.status==="paid")await reconcileAnnual(env,id,deps).catch(()=>{});
  return reply(summary(await db.prepare("SELECT * FROM annual_dns_orders WHERE order_id=? AND owner_user_id=?").bind(id,owner).first()));
 }
 return reply({error:"Não encontrado."},404);
}
export async function annualScheduled(env,ctx,deps){
 if(!env.NEW_ASAAS_DB)return;
 const rows=await env.NEW_ASAAS_DB.prepare("SELECT order_id FROM annual_dns_orders WHERE status='awaiting_payment' AND (static_qr_id IS NOT NULL OR EXISTS(SELECT 1 FROM mp_fallback_orders m WHERE m.order_id=annual_dns_orders.order_id AND m.product='annual' AND m.payment_id IS NOT NULL)) ORDER BY COALESCE(last_check_at_ms,0) LIMIT 10").all();
 await Promise.allSettled((rows.results||[]).map(row=>reconcileAnnual(env,row.order_id,deps)));
}
