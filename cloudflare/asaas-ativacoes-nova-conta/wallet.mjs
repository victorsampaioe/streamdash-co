// Wallet module. Feature remains disabled until financial/supplier/Telegram E2E validation.
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const validAmount=v=>Number.isSafeInteger(v)&&v>=200&&v<=500000;
const reply=(body,status=200)=>Response.json(body,{status,headers:{"cache-control":"no-store"}});
const first=(db,sql,...p)=>db.prepare(sql).bind(...p).first();
const run=(db,sql,...p)=>db.prepare(sql).bind(...p).run();
const all=async(db,sql,...p)=>(await db.prepare(sql).bind(...p).all()).results||[];
const blocked={error:"Carteira em homologação. Use o Pix normal."};
export async function walletEnabled(db){
 return (await first(db,"SELECT value FROM activation_wallet_config WHERE key=?","enabled"))?.value==="true";
}
async function merchant(db){
 return Object.fromEntries((await all(db,"SELECT key,value FROM merchant_config WHERE key IN (?,?)","merchant_fingerprint","environment")).map(x=>[x.key,x.value]));
}
async function walletBalance(db,owner){
 const balance=await first(db,"SELECT coalesce(sum(delta_cents),0) AS balance FROM activation_wallet_ledger WHERE owner_user_id=?",owner);
 const hold=await first(db,"SELECT owner_user_id FROM activation_wallet_holds WHERE owner_user_id=?",owner);
 return {balanceCents:Number(balance?.balance||0),held:!!hold};
}
function topupView(o){
 return {id:o.id,amountCents:o.amount_cents,status:o.status,pix:o.status==="awaiting_payment"?o.pix_payload:null,expiresAt:o.expires_at_ms?new Date(o.expires_at_ms).toISOString():null,createdAt:o.created_at_ms};
}
export function verifyWalletPayment(order,payment,config){
 return !!order&&!!payment&&typeof payment.id==="string"&&/^pay_[A-Za-z0-9_]+$/.test(payment.id)
 &&(!order.payment_id||order.payment_id===payment.id)
 &&!!order.qr_id&&payment.pixQrCodeId===order.qr_id
 &&(!payment.externalReference||payment.externalReference==="wallet-"+order.id)
 &&payment.billingType==="PIX"&&Number.isFinite(Number(payment.value))
 &&Math.round(Number(payment.value)*100)===order.amount_cents
 &&config.merchant_fingerprint===order.merchant_fingerprint&&config.environment===order.environment;
}
export async function reconcileWalletPayment(env,orderId,paymentId,deps){
 const db=env.NEW_ASAAS_DB;
 const o=await first(db,"SELECT * FROM activation_wallet_topups WHERE id=?",orderId);
 if(!o||!o.qr_id||typeof paymentId!=="string"||!/^pay_[A-Za-z0-9_]+$/.test(paymentId))return false;
 const p=await deps.paymentCall("/payments/"+encodeURIComponent(paymentId));
 const config=await merchant(db);
 // Confirm the current credential environment independently of stored configuration.
 if(p?.id!==paymentId||!verifyWalletPayment(o,p,config)||deps.asaasEnvironment()!==o.environment){
  if(o.status==="credited")await run(db,"INSERT OR IGNORE INTO activation_wallet_holds VALUES(?,?,?)",o.owner_user_id,"payment_mismatch",Date.now());
  else if(o.status==="awaiting_payment")await run(db,"UPDATE activation_wallet_topups SET status='needs_review',updated_at_ms=? WHERE id=? AND status='awaiting_payment'",Date.now(),o.id);
  return false;
 }
 const now=Date.now();
 if(p.status==="REFUNDED"){
  if(o.status==="credited")await run(db,"UPDATE activation_wallet_topups SET status='reversed',updated_at_ms=? WHERE id=? AND status='credited'",now,o.id);
  else if(o.status==="awaiting_payment")await run(db,"UPDATE activation_wallet_topups SET status='needs_review',updated_at_ms=? WHERE id=? AND status='awaiting_payment'",now,o.id);
  return true;
 }
 if(/REFUND|CHARGEBACK|DISPUT/i.test(String(p.status))){
  await run(db,"INSERT OR IGNORE INTO activation_wallet_holds VALUES(?,?,?)",o.owner_user_id,"payment_disputed",now);
  return true;
 }
 // Wait for funds RECEIVED, not merely a webhook or a pending provider status.
 if(p.status!=="RECEIVED"||o.status!=="awaiting_payment")return true;
 // One atomic update invokes the credit, ledger uniqueness and admin-event triggers.
 await run(db,"UPDATE activation_wallet_topups SET status='credited',payment_id=?,credited_at_ms=?,updated_at_ms=? WHERE id=? AND status='awaiting_payment' AND qr_id=?",p.id,now,now,o.id,o.qr_id);
 return true;
}
export async function handleWalletWebhook(env,event,deps){
 const db=env.NEW_ASAAS_DB;
 const reference=typeof event.reference==="string"&&event.reference.startsWith("wallet-")?event.reference.slice(7):"";
 // The new tables are deployed before this handler. Only matched wallet events are intercepted.
 const o=reference&&uid(reference)?await first(db,"SELECT id,qr_id FROM activation_wallet_topups WHERE id=?",reference):
 event.qrId?await first(db,"SELECT id,qr_id FROM activation_wallet_topups WHERE qr_id=?",event.qrId):null;
 if(!o)return !!reference?{matched:true,ok:false}:{matched:false};
 if(!o.qr_id||event.qrId!==o.qr_id)return {matched:true,ok:false};
 await reconcileWalletPayment(env,o.id,event.paymentId,deps);
 return {matched:true,ok:true};
}
export async function createTopup(env,owner,input,deps){
 const db=env.NEW_ASAAS_DB;
 if(!uid(input?.requestId)||!validAmount(input?.amountCents))return reply({error:"Informe um valor de R$ 2 a R$ 5.000."},400);
 const old=await first(db,"SELECT * FROM activation_wallet_topups WHERE owner_user_id=? AND request_id=?",owner,input.requestId);
 if(old)return old.amount_cents===input.amountCents?reply(topupView(old)):reply({error:"Identificador já utilizado."},409);
 if(!await deps.merchantReady())return reply({error:"Pix temporariamente indisponível."},503);
 if((await walletBalance(db,owner)).held)return reply({error:"Carteira em análise. Fale com o suporte."},409);
 const config=await merchant(db);
 if(!/^[a-f0-9]{24}$/.test(config.merchant_fingerprint||"")||config.environment!==deps.asaasEnvironment())return reply({error:"Recebedor indisponível."},503);
 const id=crypto.randomUUID(),now=Date.now(),amount=input.amountCents;
 // Limit simultaneous/unresolved issuance without reusing potentially payable QR codes.
 const inserted=await run(db,"INSERT OR IGNORE INTO activation_wallet_topups(id,owner_user_id,request_id,amount_cents,merchant_fingerprint,environment,status,created_at_ms,updated_at_ms) SELECT ?,?,?,?,?,?,'creating',?,? WHERE (SELECT count(*) FROM activation_wallet_topups WHERE owner_user_id=? AND created_at_ms>?)<4",id,owner,input.requestId,amount,config.merchant_fingerprint,config.environment,now,now,owner,now-3600000);
 if(!inserted.meta?.changes){
  const same=await first(db,"SELECT * FROM activation_wallet_topups WHERE owner_user_id=? AND request_id=?",owner,input.requestId);
  return same&&same.amount_cents===amount?reply(topupView(same)):reply({error:"Limite de recargas. Confira seu histórico."},429);
 }
 try{
  const keys=await deps.paymentCall("/pix/addressKeys?status=ACTIVE&limit=100");
  const key=(keys?.data||[]).find(k=>k?.status==="ACTIVE"&&typeof(k.key||k.addressKey)==="string");
  if(!key)throw Error("no_pix_key");
  const qr=await deps.paymentCall("/pix/qrCodes/static",{method:"POST",body:{addressKey:key.key||key.addressKey,description:"Recarga de ativação",value:amount/100,format:"ALL",expirationSeconds:1800,allowsMultiplePayments:false,externalReference:"wallet-"+id}});
  if(typeof qr?.id!=="string"||qr.id.length<8||qr.id.length>120||typeof qr.payload!=="string"||qr.payload.length<40||qr.payload.length>4096)throw Error("invalid_qr");
  const saved=await run(db,"UPDATE activation_wallet_topups SET qr_id=?,pix_payload=?,expires_at_ms=?,status='awaiting_payment',updated_at_ms=? WHERE id=? AND status='creating'",qr.id,qr.payload,Date.now()+1800000,Date.now(),id);
  if(!saved.meta?.changes)throw Error("invalid_state");
  const result=topupView(await first(db,"SELECT * FROM activation_wallet_topups WHERE id=?",id));
  if(typeof qr.encodedImage==="string"&&qr.encodedImage.length<50000)result.qrImage=qr.encodedImage;
  return reply(result,201);
 }catch{
  await run(db,"UPDATE activation_wallet_topups SET status='needs_review',updated_at_ms=? WHERE id=? AND status='creating'",Date.now(),id).catch(()=>{});
  return reply({error:"Recarga em análise. Confira seu extrato antes de gerar outro Pix.",id},503);
 }
}
export async function spendWallet(env,owner,input,deps,ctx){
 const db=env.NEW_ASAAS_DB;
 const appId=input?.appId,mac=typeof appId==="string"&&deps.activationIdentifier?deps.activationIdentifier(appId,input?.mac):deps.macAddress(input?.mac);
 if(!uid(input?.requestId)||!mac||typeof appId!=="string"||!/^[A-Za-z0-9_-]{5,90}$/.test(appId)||input.acknowledged!==true||!Number.isSafeInteger(input.expectedCents))return reply({error:"Confira o aplicativo, o MAC (ou Gmail) e o valor."},400);
 const password=deps.appPassword?deps.appPassword(appId,input?.appPassword):undefined;
 if(password===null)return reply({error:"Informe a senha do aplicativo (a mesma usada junto com o Gmail)."},400);
 const existing=await first(db,"SELECT * FROM pix_orders WHERE owner_user_id=? AND idempotency_token=?",owner,input.requestId);
 if(existing){
  const debit=await first(db,"SELECT order_id FROM activation_wallet_spends WHERE order_id=?",existing.order_id);
  if(!debit||existing.app_id!==appId||existing.mac_normalized!==mac||existing.amount_cents!==input.expectedCents)return reply({error:!debit&&existing.app_id===appId&&existing.mac_normalized===mac?"Já existe um pedido Pix para este aplicativo e MAC. Confira Minhas ativações antes de pagar com saldo.":"Pedido já existente. Consulte o histórico."},409);
  return reply(await deps.summarizeOrder(existing,false));
 }
 if(deps.activationsPaused&&await deps.activationsPaused())return reply({error:"🔧 Ativação de aplicativos em manutenção — voltamos já! Nenhum saldo foi debitado."},503);
 if(!await deps.merchantReady())return reply({error:"Ativações temporariamente indisponíveis."},503);
 const app=await first(env.APP_DB,"SELECT app_id,sale_price_cents AS cents FROM app_catalog WHERE app_id=? AND is_active=1 AND sale_price_cents>=100",appId);
 if(!app||app.cents!==input.expectedCents)return reply({error:"O preço mudou. Atualize o catálogo antes de confirmar."},409);
 const conflict=await first(db,"SELECT order_id,status,external_reference FROM pix_orders WHERE owner_user_id=? AND app_id=? AND mac_normalized=? AND (status IN ('prepared','creating_customer','creating_payment','awaiting_payment','confirmed','received','paid_pending_activation','needs_review') OR (status='activated' AND created_at_ms>?)) ORDER BY created_at_ms DESC LIMIT 1",owner,appId,mac,Date.now()-1800000);
 if(conflict)return reply({conflictOrderId:conflict.order_id,error:conflict.status==="awaiting_payment"&&!conflict.external_reference.startsWith("wallet-order-")?"Já existe um Pix aguardando pagamento para este aplicativo e MAC. Confira Minhas ativações; não será debitado saldo enquanto houver Pix em aberto.":"Já existe uma ativação em andamento ou recente para este MAC. Confira Minhas ativações."},409);
 const config=await merchant(db);
 if(!/^[a-f0-9]{24}$/.test(config.merchant_fingerprint||"")||config.environment!==deps.asaasEnvironment())return reply(blocked,503);
 const state=await walletBalance(db,owner);
 if(state.held||state.balanceCents<app.cents)return reply({error:state.held?"Carteira em análise.":"Saldo insuficiente. Adicione saldo ou use o Pix normal."},409);
 const id=crypto.randomUUID(),now=Date.now();
 // Gmail apps: seal the app password first, so no balance is debited if it cannot be protected.
 if(password!==undefined){
  try{await deps.sealAppPassword(id,password);}
  catch{return reply({error:"Não foi possível proteger a senha do aplicativo. Nenhum saldo foi debitado."},503);}
 }
 try{
  // One D1 transaction: either the new paid order AND its debit exist or neither exists.
  // No fabricated Asaas payment ID. The supplier validates the stored wallet debit.
  await db.batch([
   db.prepare("INSERT INTO pix_orders(order_id,activation_request_id,owner_user_id,app_id,mac_normalized,amount_cents,asaas_environment,merchant_fingerprint,external_reference,status,created_at_ms,updated_at_ms,paid_at_ms,last_payment_check_at_ms,idempotency_token) VALUES(?,?,?,?,?,?,?,?,?,'paid_pending_activation',?,?,?,?,?)").bind(id,id,owner,appId,mac,app.cents,config.environment,config.merchant_fingerprint,"wallet-order-"+id,now,now,now,now,input.requestId),
   db.prepare("INSERT INTO activation_wallet_spends VALUES(?,?,?,?)").bind(id,owner,app.cents,now)
  ]);
 }catch{
  // Unique order token and the debit guard prevent double spending.
  const same=await first(db,"SELECT p.* FROM pix_orders p JOIN activation_wallet_spends s ON s.order_id=p.order_id WHERE p.owner_user_id=? AND p.idempotency_token=?",owner,input.requestId);
  if(same&&same.app_id===appId&&same.mac_normalized===mac&&same.amount_cents===app.cents)return reply(await deps.summarizeOrder(same,false));
  return reply({error:"Não foi possível debitar. Confira o saldo e seus pedidos antes de tentar novamente."},409);
 }
 if(ctx?.waitUntil)ctx.waitUntil(deps.submitWalletOrder(id).catch(()=>{}));
 return reply(await deps.summarizeOrder(await first(db,"SELECT * FROM pix_orders WHERE order_id=?",id),false),201);
}
export async function walletApi(request,env,ctx,deps){
 const db=env.NEW_ASAAS_DB,u=new URL(request.url);
 const owner=await deps.authenticatedOwner(request);
 if(!owner)return reply({error:"Entre novamente na sua conta."},401);
 const enabled=await walletEnabled(db);
 if(request.method==="GET"&&u.pathname==="/v1/wallet/summary"){
  const balance=await walletBalance(db,owner);
  const ledger=await all(db,"SELECT kind,reference_id AS referenceId,delta_cents AS deltaCents,created_at_ms AS createdAt FROM activation_wallet_ledger WHERE owner_user_id=? ORDER BY created_at_ms DESC,id DESC LIMIT 60",owner);
  const topups=await all(db,"SELECT * FROM activation_wallet_topups WHERE owner_user_id=? ORDER BY created_at_ms DESC LIMIT 20",owner);
  return reply({enabled,...balance,ledger,topups:topups.map(topupView)});
 }
 if(request.method==="GET"&&u.pathname==="/v1/wallet/topup"){
  const id=u.searchParams.get("id");
  if(!uid(id))return reply({error:"Recarga inválida."},400);
  const o=await first(db,"SELECT * FROM activation_wallet_topups WHERE id=? AND owner_user_id=?",id,owner);
  return o?reply(topupView(o)):reply({error:"Recarga não encontrada."},404);
 }
 if(!enabled)return reply(blocked,503);
 if(request.method!=="POST")return reply({error:"Operação inválida."},405);
 if(!await deps.hasPaidEntitlement(request,owner))return reply({error:"Ativações disponíveis para assinantes e revendedores ativos."},403);
 if(Number(request.headers.get("content-length")||0)>4096)return reply({error:"Solicitação inválida."},413);
 const raw=await request.text();
 if(raw.length>4096)return reply({error:"Solicitação inválida."},413);
 let input;try{input=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
 if(u.pathname==="/v1/wallet/topup")return createTopup(env,owner,input,deps);
 if(u.pathname==="/v1/wallet/spend")return spendWallet(env,owner,input,deps,ctx);
 return reply({error:"Operação inválida."},404);
}

export async function walletScheduled(env,ctx,deps){
 const db=env.NEW_ASAAS_DB;
 // Reconcile existing balances even if new purchases are paused.
 const now=Date.now();
 const pending=await all(db,"SELECT id,qr_id FROM activation_wallet_topups WHERE status='awaiting_payment' AND qr_id IS NOT NULL AND created_at_ms>? AND coalesce(last_checked_at_ms,0)<? ORDER BY coalesce(last_checked_at_ms,0) LIMIT 5",now-7*86400000,now-60000);
 for(const o of pending){
  const claimed=await run(db,"UPDATE activation_wallet_topups SET last_checked_at_ms=? WHERE id=? AND status='awaiting_payment' AND coalesce(last_checked_at_ms,0)<?",now,o.id,now-60000);
  if(!claimed.meta?.changes)continue;
  try{
   const result=await deps.paymentCall("/payments?pixQrCodeId="+encodeURIComponent(o.qr_id)+"&limit=10");
   for(const p of (result?.data||[])){if(p.pixQrCodeId===o.qr_id&&p.status==="RECEIVED"){await reconcileWalletPayment(env,o.id,p.id,deps);break;}}
  }catch{}
 }
 const orders=await all(db,"SELECT p.order_id FROM pix_orders p JOIN activation_wallet_spends w ON p.order_id=w.order_id WHERE p.status='paid_pending_activation' AND p.supplier_state='not_submitted' ORDER BY p.created_at_ms LIMIT 5");
 for(const o of orders)await deps.submitWalletOrder(o.order_id).catch(()=>{});
 // Never blindly retry a supplier call whose result is uncertain.
 await run(db,"UPDATE pix_orders SET status='needs_review',supplier_state='needs_review',last_error_code='wallet_supplier_timeout',updated_at_ms=? WHERE external_reference LIKE 'wallet-order-%' AND status='paid_pending_activation' AND supplier_state='submitting' AND updated_at_ms<?",now,now-300000);
}
export async function walletAdminEvents(env){
 const db=env.NEW_ASAAS_DB;
 return all(db,"SELECT topup_id AS topupId,owner_user_id AS ownerId,amount_cents AS amountCents,balance_before_cents AS balanceBeforeCents,balance_after_cents AS balanceAfterCents,created_at_ms AS createdAt FROM activation_wallet_admin_events WHERE forwarded_at_ms IS NULL ORDER BY created_at_ms LIMIT ?",20);
}
export async function acknowledgeWalletAdminEvent(env,id){
 if(!uid(id))return false;
 await run(env.NEW_ASAAS_DB,"UPDATE activation_wallet_admin_events SET forwarded_at_ms=coalesce(forwarded_at_ms,?) WHERE topup_id=?",Date.now(),id);
 return true;
}
