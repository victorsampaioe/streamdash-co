/**
 * TV+ Express codes — isolated Asaas checkout addon.
 *
 * Imported by the existing activation Asaas Worker so the production Asaas
 * credential is reused WITHOUT copying it to a new project or browser.
 * Provider token remains Cloudflare secret TVPLUS_OMC_API_KEY.
 * Both payment and fulfillment are disabled by default in TVPLUS_DB.
 *
 * Product identity/authorized resale, period/package and price must be
 * independently verified before setting any production switch to true.
 */
const PROVIDER_BASE="https://back.omcpanel.com/v1/reseller-api";
const HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"private,no-store",
  "x-content-type-options":"nosniff","x-robots-tag":"noindex,nofollow"};
const CODE=/^[0-9]{16}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9-]{27,36}$/i;
const VALID_KEY=/^rk_live_[a-zA-Z0-9_-]{43}$/;
const TEN_PER_DAY=10;
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:HEADERS});}
function safe(value,max=100){return typeof value==="string"?value.trim().slice(0,max):"";}
function dayBrasilia(now=Date.now()){
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(now));
  const field=t=>parts.find(x=>x.type===t)?.value||"";
  return field("year")+"-"+field("month")+"-"+field("day");
}
async function settings(db){
  const result=await db.prepare("SELECT key,value FROM tvplus_settings").all();
  return Object.fromEntries((result.results||[]).map(x=>[x.key,x.value]));
}
function configured(env,cfg,mode="checkout") {
  const price=Number(cfg.price_cents),period=Number(cfg.period_index);
  return Boolean(env.TVPLUS_DB&&typeof env.TVPLUS_OMC_API_KEY==="string"&&
    VALID_KEY.test(env.TVPLUS_OMC_API_KEY)&&
    /^[a-f0-9]{64}$/i.test(env.TVPLUS_CODE_AES_KEY||"")&&
    (mode==="fulfillment"||cfg.checkout_enabled==="true")&&cfg.auto_fulfillment_enabled==="true"&&
    cfg.licensed_resale_verified==="true"&&cfg.supplier_product_verified==="true"&&
    Number.isSafeInteger(price)&&price>=100&&price<=999999&&
    Number.isSafeInteger(period)&&period>0&&
    cfg.daily_limit===String(TEN_PER_DAY));
}
async function omc(env,path,{method="GET",body,idempotencyKey}={}){
  if(!VALID_KEY.test(env.TVPLUS_OMC_API_KEY||""))throw Error("provider_key_missing");
  if(!["/me","/catalog/periods","/catalog/packages","/codes"].includes(path))throw Error("invalid_provider_path");
  const response=await fetch(PROVIDER_BASE+path,{
    method,
    headers:{Authorization:"Bearer "+env.TVPLUS_OMC_API_KEY,Accept:"application/json",
      ...(method==="POST"?{"Content-Type":"application/json","Idempotency-Key":idempotencyKey}:{})},
    body:method==="POST"?JSON.stringify(body):undefined,
    redirect:"manual",signal:AbortSignal.timeout(12000),
    cf:{cacheTtl:0,cacheEverything:false},
  });
  if(response.status>=300&&response.status<400){
    const location=response.headers.get("location");
    let destination="unknown";
    try {
      const parsed=new URL(location||"",PROVIDER_BASE+path);
      destination=parsed.hostname==="back.omcpanel.com"?"same_host":"external_host";
    }catch{}
    throw Error("provider_redirect_"+response.status+"_"+destination);
  }
  const raw=await response.text();
  if(raw.length>80000)throw Error("provider_response_too_large");
  let data;try{data=JSON.parse(raw);}catch{throw Error("provider_bad_json");}
  if(!response.ok){
    // No provider error payloads, balances or keys ever appear in user-visible errors.
    throw Error("provider_http_"+response.status);
  }
  return data;
}
async function periodAndPackageValid(env,periodIndex,packageId){
  const [periods,packages]=await Promise.all([omc(env,"/catalog/periods"),omc(env,"/catalog/packages")]);
  if(periodIndex!==5||packageId!==316||!Array.isArray(periods?.data)||!periods.data.some(x=>x.periodIndex===5&&x.periodType==="DAY"&&x.quantity===30&&x.creditCost===1))return false;
  if(!Array.isArray(packages?.data))return false;
  if(packageId!==null&&!packages.data.some(x=>x.id===packageId))return false;
  if(packageId===null&&!packages.data.some(x=>x.isDefault===true))return false;
  return true;
}
async function aesKey(hex){
  const bytes=Uint8Array.from(hex.match(/../g),x=>parseInt(x,16));
  return crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt","decrypt"]);
}
function b64(bytes){let s="";for(const x of bytes)s+=String.fromCharCode(x);return btoa(s);}
function unb64(txt){return Uint8Array.from(atob(txt),c=>c.charCodeAt(0));}
async function encryptCode(code,orderId,hex){
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt(
    {name:"AES-GCM",iv:nonce,additionalData:new TextEncoder().encode(orderId)},
    await aesKey(hex),new TextEncoder().encode(code)
  );
  return {cipher:b64(new Uint8Array(bytes)),nonce:b64(nonce)};
}
async function decryptCode(order,hex){
  if(!order?.code_ciphertext||!order?.code_nonce||!/^[a-f0-9]{64}$/i.test(hex||""))return null;
  try{
    const bytes=await crypto.subtle.decrypt(
      {name:"AES-GCM",iv:unb64(order.code_nonce),additionalData:new TextEncoder().encode(order.order_id)},
      await aesKey(hex),unb64(order.code_ciphertext)
    );
    const code=new TextDecoder().decode(bytes);
    return CODE.test(code)?code:null;
  }catch{return null;}
}
async function summary(env,row,paymentCall,{showQr=false,showCode=false}={}){
  const result={orderId:row.order_id,status:row.status,amountCents:row.amount_cents,
    periodIndex:row.period_index,day:row.day_brt,createdAt:row.created_at_ms,
    paid:!!row.paid_at_ms,delivered:row.status==="delivered",
    pix:row.status==="awaiting_payment"?row.asaas_qr_payload||null:null,
    code:null,qrImage:row.status==="awaiting_payment"&&row.static_qr_id?row.asaas_qr_image||null:null,expiresAt:row.asaas_qr_expires_at||null};
  if(showQr&&row.status==="awaiting_payment"&&!row.static_qr_id&&row.asaas_payment_id){
    try {
      const qr=await paymentCall("/payments/"+encodeURIComponent(row.asaas_payment_id)+"/pixQrCode");
      result.pix=typeof qr?.payload==="string"?qr.payload.slice(0,4096):result.pix;
      result.qrImage=typeof qr?.encodedImage==="string"&&qr.encodedImage.length<50000?qr.encodedImage:null;
      result.expiresAt=typeof qr?.expirationDate==="string"?qr.expirationDate:result.expiresAt;
      if(result.pix&&!row.asaas_qr_payload)await env.TVPLUS_DB.prepare(
        "UPDATE tvplus_orders SET asaas_qr_payload=?,asaas_qr_expires_at=? WHERE order_id=?"
      ).bind(result.pix,result.expiresAt||null,row.order_id).run();
    }catch{}
  }
  if(showCode&&row.status==="delivered"){
    result.code=await decryptCode(row,env.TVPLUS_CODE_AES_KEY);
  }
  return result;
}
async function currentMerchant(env){
  const row=await env.NEW_ASAAS_DB.prepare(
    "SELECT value FROM merchant_config WHERE key='merchant_fingerprint'"
  ).first();
  return /^[a-f0-9]{24}$/.test(row?.value||"")?row.value:null;
}
/**
 * Reserve one purchase slot atomically; reject 11th new checkout.
 * An abandoned pending checkout intentionally keeps its day's slot.
 * This conservative policy guarantees at most 10 new orders each BRT day.
 */
async function reserveOne(db,day){
  const result=await db.prepare(
    "INSERT INTO tvplus_daily_checkout(day_brt,reservations) VALUES(?,1) "+
    "ON CONFLICT(day_brt) DO UPDATE SET reservations=reservations+1 WHERE reservations<?"
  ).bind(day,TEN_PER_DAY).run();
  return Number(result.meta?.changes||0)===1;
}
async function createCheckout(env,userId,input,deps){
  const db=env.TVPLUS_DB;
  if(!db)return {status:503,data:{error:"tvplus_preparando"}};
  const cfg=await settings(db);
  if(!configured(env,cfg)||!(await deps.merchantReady(env,false)))
    return {status:503,data:{error:"TV+ Express ainda não está disponível para compras.",charged:false}};
  const requestId=input?.requestId;
  if(!UUID.test(requestId||"")||input?.acknowledged!==true)
    return {status:400,data:{error:"Confirme as condições da compra.",charged:false}};
  const old=await db.prepare("SELECT * FROM tvplus_orders WHERE owner_user_id=? AND request_id=?")
    .bind(userId,requestId).first();
  if(old)return {status:200,data:await summary(env,old,deps.paymentCall,{showQr:true,showCode:true})};
  const price=Number(cfg.price_cents),period=Number(cfg.period_index),
    pkg=cfg.package_id===""?null:Number(cfg.package_id);
  if(pkg!==null&&(!Number.isSafeInteger(pkg)||pkg<1))
    return {status:503,data:{error:"Pacote ainda não configurado."}};
  if(!(await periodAndPackageValid(env,period,pkg)))
    return {status:503,data:{error:"Período ou pacote não confirmado pelo fornecedor."}};
  let supplierReady=false;
  try{const me=await omc(env,"/me"),d=me?.data; supplierReady=Array.isArray(d?.key?.scopes)&&d.key.scopes.includes("write")&&Number.isFinite(d.balance)&&d.balance>=1&&Number.isFinite(d.usageToday?.creditsRemaining)&&d.usageToday.creditsRemaining>=1&&Number.isFinite(d.usageToday?.operationsRemaining)&&d.usageToday.operationsRemaining>=1;}catch{}
  if(!supplierReady)return {status:503,data:{error:"Geração de código temporariamente indisponível. Nenhum Pix foi emitido.",charged:false}};
  const merchant=await currentMerchant(env);
  if(!merchant)return {status:503,data:{error:"Recebedor não validado."}};
  let activePixKey;
  try{const keys=await deps.paymentCall("/pix/addressKeys?status=ACTIVE&limit=100");const selected=(Array.isArray(keys?.data)?keys.data:[]).find(x=>x?.status==="ACTIVE"&&typeof(x.key||x.addressKey)==="string"&&String(x.key||x.addressKey).length>=5);activePixKey=selected?.key||selected?.addressKey;}catch{}
  if(!activePixKey)return {status:503,data:{error:"Chave Pix indisponível. Nenhuma cobrança foi criada.",charged:false}};
  const now=Date.now(),day=dayBrasilia(now),id=crypto.randomUUID(),
    extRef="tvplus-"+id,idem="sm-tvp-"+id;
  if(!(await reserveOne(db,day)))
    return {status:429,data:{error:"Limite de 10 compras diárias atingido. Volte amanhã.",charged:false}};
  const envName=deps.asaasHost(env)?.includes("sandbox")?"sandbox":"production";
  try{
    const inserted=await db.prepare(
      "INSERT OR IGNORE INTO tvplus_orders(order_id,owner_user_id,request_id,idempotency_key,day_brt,"+
      "amount_cents,period_index,package_id,asaas_environment,asaas_merchant_fingerprint,"+
      "external_reference,status,created_at_ms,updated_at_ms) "+
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,'reserved',?,?)"
    ).bind(id,userId,requestId,idem,day,price,period,pkg,envName,merchant,extRef,now,now).run();
    if(Number(inserted.meta?.changes||0)!==1){
      await db.prepare("UPDATE tvplus_daily_checkout SET reservations=reservations-1 "+
        "WHERE day_brt=? AND reservations>0").bind(day).run();
      return {status:409,data:{error:"Já existe uma compra com este identificador."}};
    }
  }catch{
    await db.prepare("UPDATE tvplus_daily_checkout SET reservations=reservations-1 "+
      "WHERE day_brt=? AND reservations>0").bind(day).run().catch(()=>{});
    return {status:503,data:{error:"Não foi possível reservar esta compra. Nenhum Pix foi emitido."}};
  }
  try{
    const creating=await db.prepare("UPDATE tvplus_orders SET status='creating_payment',updated_at_ms=? WHERE order_id=? AND status='reserved'").bind(Date.now(),id).run();
    if(creating.meta?.changes!==1)throw Error("unexpected_order_state");
    const qr=await deps.paymentCall("/pix/qrCodes/static",{method:"POST",body:{addressKey:activePixKey,description:"Ativação",value:price/100,format:"ALL",expirationSeconds:1800,allowsMultiplePayments:false,externalReference:extRef}});
    const qrId=typeof qr?.id==="string"&&qr.id.length>=8&&qr.id.length<=120?qr.id:null;
    const payload=typeof qr?.payload==="string"&&qr.payload.length>=40&&qr.payload.length<=4096?qr.payload:null;
    const image=typeof qr?.encodedImage==="string"&&qr.encodedImage.length<50000?qr.encodedImage:null;
    if(!qrId||!payload)throw Error("invalid_static_pix_response");
    const saved=await db.prepare("UPDATE tvplus_orders SET status='awaiting_payment',static_qr_id=?,asaas_qr_payload=?,asaas_qr_image=?,asaas_qr_expires_at=?,updated_at_ms=? WHERE order_id=? AND status='creating_payment'").bind(qrId,payload,image,new Date(Date.now()+1800000).toISOString(),Date.now(),id).run();
    if(saved.meta?.changes!==1)throw Error("unexpected_order_state");
    const current=await db.prepare("SELECT * FROM tvplus_orders WHERE order_id=?").bind(id).first();
    return {status:201,data:await summary(env,current,deps.paymentCall,{showQr:true})};
  }catch{
    // A payment may have been created before a timeout. No automatic second charge.
    await db.prepare("UPDATE tvplus_orders SET status='needs_review',updated_at_ms=?,"+
      "provider_error_code='asaas_request_uncertain' WHERE order_id=?")
      .bind(Date.now(),id).run().catch(()=>{});
    return {status:503,data:{orderId:id,error:"Não foi possível concluir o Pix. Confira o pedido com o suporte antes de repetir."}};
  }
}
export async function reconcileTvplusPayment(env,orderId,deps){
  if(!env.TVPLUS_DB||!UUID.test(orderId||""))return;
  const db=env.TVPLUS_DB;
  let order=await db.prepare("SELECT * FROM tvplus_orders WHERE order_id=?").bind(orderId).first();
  if(!order||["cancelled","refunded","delivered","needs_review"].includes(order.status))return;
  if(order.static_qr_id&&!order.asaas_payment_id&&order.status==="awaiting_payment"){
    if(await currentMerchant(env)!==order.asaas_merchant_fingerprint)return;
    const list=await deps.paymentCall("/payments?pixQrCodeId="+encodeURIComponent(order.static_qr_id)+"&limit=10");
    const matches=(Array.isArray(list?.data)?list.data:[]).filter(p=>p?.pixQrCodeId===order.static_qr_id&&p.billingType==="PIX"&&Math.round(Number(p.value)*100)===order.amount_cents&&/^pay_[a-zA-Z0-9_-]+$/.test(p.id||""));
    if(matches.length>1){await db.prepare("UPDATE tvplus_orders SET status='needs_review',provider_error_code='multiple_payments' WHERE order_id=? AND status='awaiting_payment'").bind(orderId).run();return;}
    if(matches.length!==1)return;
    await db.prepare("UPDATE tvplus_orders SET asaas_payment_id=?,updated_at_ms=? WHERE order_id=? AND static_qr_id=? AND asaas_payment_id IS NULL AND status='awaiting_payment'").bind(matches[0].id,Date.now(),orderId,order.static_qr_id).run();
    order=await db.prepare("SELECT * FROM tvplus_orders WHERE order_id=?").bind(orderId).first();
  }
  if(!order?.asaas_payment_id||(!order.static_qr_id&&!order.asaas_customer_id))return;
  const payment=await deps.paymentCall("/payments/"+encodeURIComponent(order.asaas_payment_id));
  const merchant=await currentMerchant(env);
  if(merchant!==order.asaas_merchant_fingerprint||
     payment?.id!==order.asaas_payment_id||
     (payment?.externalReference&&payment.externalReference!==order.external_reference)||
     (order.static_qr_id?payment?.pixQrCodeId!==order.static_qr_id:(payment?.externalReference!==order.external_reference||payment?.customer!==order.asaas_customer_id))||
     payment?.billingType!=="PIX"||
     Math.round(Number(payment?.value)*100)!==order.amount_cents){
    await db.prepare("UPDATE tvplus_orders SET status='needs_review',provider_error_code='payment_mismatch',updated_at_ms=? WHERE order_id=?")
      .bind(Date.now(),orderId).run();return;
  }
  if(["REFUNDED","CHARGEBACK_REQUESTED","CHARGEBACK_DISPUTE"].includes(payment?.status)){
    await db.prepare("UPDATE tvplus_orders SET status='needs_review',provider_error_code='refund_or_dispute',updated_at_ms=? WHERE order_id=?")
      .bind(Date.now(),orderId).run();return;
  }
  // Same conservative payment threshold used by existing app activations.
  if(payment?.status!=="RECEIVED")return;
  await db.prepare("UPDATE tvplus_orders SET status='paid',paid_at_ms=COALESCE(paid_at_ms,?),"+
    "updated_at_ms=? WHERE order_id=? AND status='awaiting_payment'")
    .bind(Date.now(),Date.now(),orderId).run();
  const cfg=await settings(db);
  if(!configured(env,cfg,"fulfillment")||!(await deps.merchantReady(env,false)))return;
  const claim=await db.prepare(
    "UPDATE tvplus_orders SET status='fulfilling',fulfillment_status='processing',updated_at_ms=? "+
    "WHERE order_id=? AND status='paid' AND fulfillment_status='not_started'"
  ).bind(Date.now(),orderId).run();
  if(Number(claim.meta?.changes||0)!==1)return;
  try{
    // No customer PII goes to OMC. The period/package and exact same payload are
    // persisted in the original order; retries must reuse this Idempotency-Key.
    const body={quantity:1,periodIndex:order.period_index,
      ...(order.package_id!==null?{packageId:order.package_id}:{})};
    const response=await omc(env,"/codes",{
      method:"POST",body,idempotencyKey:order.idempotency_key
    });
    const codes=response?.data?.codes;
    if(response?.data?.requested!==1||response?.data?.generated!==1||
       response?.data?.failed!==0||!Array.isArray(codes)||codes.length!==1||!CODE.test(codes[0]))
      throw Error("unexpected_provider_reply");
    const encrypted=await encryptCode(codes[0],orderId,env.TVPLUS_CODE_AES_KEY);
    await db.prepare("UPDATE tvplus_orders SET status='delivered',fulfillment_status='delivered',"+
      "code_ciphertext=?,code_nonce=?,provider_request_id=?,provider_error_code=NULL,"+
      "delivered_at_ms=?,updated_at_ms=? WHERE order_id=? AND status='fulfilling'")
      .bind(encrypted.cipher,encrypted.nonce,safe(response.meta?.requestId,80)||null,
        Date.now(),Date.now(),orderId).run();
  }catch{
    // Never automatically re-issue a different code after an uncertain response.
    // A human must reconcile by the original provider Idempotency-Key.
    await db.prepare("UPDATE tvplus_orders SET status='needs_review',fulfillment_status='review',"+
      "provider_error_code='code_issue_uncertain',updated_at_ms=? WHERE order_id=? AND status='fulfilling'")
      .bind(Date.now(),orderId).run().catch(()=>{});
  }
}
export async function handleTvplusWebhook(env,event,ctx,deps){
  if(!env.TVPLUS_DB||!event?.paymentId)return false;
  const row=await env.TVPLUS_DB.prepare(
    "SELECT order_id FROM tvplus_orders WHERE (asaas_payment_id=? AND external_reference=?) OR (static_qr_id IS NOT NULL AND static_qr_id=?)"
  ).bind(event.paymentId,event.reference||"",event.qrId||"").first();
  if(!row)return false;
  const saved=await env.TVPLUS_DB.prepare(
    "INSERT OR IGNORE INTO tvplus_webhook_receipts(event_id,order_id,asaas_payment_id,"+
    "event_type,received_at_ms) VALUES(?,?,?,?,?)"
  ).bind(event.eventId,row.order_id,event.paymentId,event.eventType,Date.now()).run();
  if(Number(saved.meta?.changes||0)===1&&["PAYMENT_RECEIVED","PAYMENT_CONFIRMED"].includes(event.eventType))
    ctx?.waitUntil(reconcileTvplusPayment(env,row.order_id,deps).catch(()=>{}));
  return true;
}

// The promotional ledger is separate from paid TV+ purchases. Five atomic
// slots are claimed in the same D1 transaction that confirms a SmartOne Pix.
async function smartoneGiftState(env,userId){
  const db=env.NEW_ASAAS_DB;
  const cfg=await db.prepare("SELECT enabled FROM smartone_gift_campaign WHERE id=1").first();
  const count=await db.prepare("SELECT COUNT(*) AS n FROM smartone_gift_claims").first();
  const gift=await db.prepare("SELECT order_id,status,code_ciphertext,code_nonce FROM smartone_gift_claims WHERE owner_user_id=?").bind(userId).first();
  const remaining=Math.max(0,5-Number(count?.n||0));
  return {active:cfg?.enabled===1&&remaining>0,remaining,limit:5,
    gift:gift?{status:gift.status,code:gift.status==="delivered"?await decryptCode(gift,env.TVPLUS_CODE_AES_KEY):null}:null};
}
async function fulfillSmartoneGift(env){
  const db=env.NEW_ASAAS_DB;
  if(!db||!env.TVPLUS_DB)return;
  const order=await db.prepare("SELECT g.order_id,g.slot FROM smartone_gift_claims g JOIN pix_orders p ON p.order_id=g.order_id WHERE g.status='reserved' AND p.paid_at_ms IS NOT NULL AND p.status IN('paid_pending_activation','activated') ORDER BY g.slot LIMIT 1").first();
  if(!order)return;
  const cfg=await settings(env.TVPLUS_DB);
  if(!configured(env,cfg,"fulfillment")||Number(cfg.period_index)!==5||Number(cfg.package_id)!==316)return;
  if(!await periodAndPackageValid(env,5,316))return;
  const me=await omc(env,"/me"),d=me?.data;
  if(!Array.isArray(d?.key?.scopes)||!d.key.scopes.includes("write")||!Number.isFinite(d.balance)||d.balance<1||!Number.isFinite(d.usageToday?.creditsRemaining)||d.usageToday.creditsRemaining<1||!Number.isFinite(d.usageToday?.operationsRemaining)||d.usageToday.operationsRemaining<1)return;
  const claim=await db.prepare("UPDATE smartone_gift_claims SET status='fulfilling',updated_at_ms=? WHERE slot=? AND status='reserved' AND EXISTS(SELECT 1 FROM pix_orders p WHERE p.order_id=smartone_gift_claims.order_id AND p.paid_at_ms IS NOT NULL AND p.status IN('paid_pending_activation','activated'))").bind(Date.now(),order.slot).run();
  if(claim.meta?.changes!==1)return;
  try{
    const response=await omc(env,"/codes",{method:"POST",body:{quantity:1,periodIndex:5,packageId:316},idempotencyKey:"sm-smartone-gift-"+order.order_id});
    const codes=response?.data?.codes;
    if(response?.data?.requested!==1||response?.data?.generated!==1||response?.data?.failed!==0||!Array.isArray(codes)||codes.length!==1||!CODE.test(codes[0]))throw Error("unexpected_provider_reply");
    const encrypted=await encryptCode(codes[0],order.order_id,env.TVPLUS_CODE_AES_KEY);
    const saved=await db.prepare("UPDATE smartone_gift_claims SET status='delivered',code_ciphertext=?,code_nonce=?,provider_request_id=?,updated_at_ms=? WHERE slot=? AND status='fulfilling'").bind(encrypted.cipher,encrypted.nonce,safe(response.meta?.requestId,80)||null,Date.now(),order.slot).run();
    if(saved.meta?.changes!==1)throw Error("gift_save_uncertain");
  }catch{
    // Never buy another code after an ambiguous upstream outcome.
    await db.prepare("UPDATE smartone_gift_claims SET status='needs_review',updated_at_ms=? WHERE slot=? AND status='fulfilling'").bind(Date.now(),order.slot).run().catch(()=>{});
  }
}

export async function tvplusApi(request,env,ctx,deps){
  const origin=request.headers.get("origin")||"",path=new URL(request.url).pathname;
  if(!env.TVPLUS_DB)return reply({error:"tvplus_unavailable"},503);
  let userId;try{userId=await deps.authenticatedOwner(request);}catch{return reply({error:"auth_unavailable"},503);}
  if(!userId)return reply({error:"login_required"},401);
  if(request.method==="GET"&&path==="/v1/tvplus/smartone-gift")return reply(await smartoneGiftState(env,userId));
  if(request.method==="GET"&&path==="/v1/tvplus/ready"){
    const cfg=await settings(env.TVPLUS_DB);
    const period=Number(cfg.period_index),price=Number(cfg.price_cents);
    const day=dayBrasilia(),record=await env.TVPLUS_DB.prepare(
      "SELECT reservations FROM tvplus_daily_checkout WHERE day_brt=?").bind(day).first();
    const ready=configured(env,cfg)&&await deps.merchantReady(env,false);
    return reply({ready,limit:TEN_PER_DAY,remaining:Math.max(0,TEN_PER_DAY-Number(record?.reservations||0)),
      priceCents:Number.isInteger(price)&&price>0?price:null,periodIndex:period>0?period:null,
      label:"TV+ Express",message:ready?"Compra disponível":"Integração em preparação."});
  }
  if(request.method==="POST"&&path==="/v1/tvplus/create"){
    let paid=false;try{paid=await deps.hasPaidAppEntitlement(request,userId);}catch{return reply({error:"entitlement_unavailable"},503);}
    if(!paid)return reply({error:"Assinatura ativa ou créditos de revenda necessários."},403);
    const raw=await request.text();
    if(raw.length>1800)return reply({error:"request_too_large"},413);
    let input;try{input=JSON.parse(raw);}catch{return reply({error:"invalid_json"},400);}
    const order=await createCheckout(env,userId,input,deps);
    return reply(order.data,order.status);
  }
  if(request.method==="GET"&&path==="/v1/tvplus/orders"){
    const r=await env.TVPLUS_DB.prepare(
      "SELECT order_id AS orderId,status,amount_cents AS amountCents,"+
      "period_index AS periodIndex,created_at_ms AS createdAt "+
      "FROM tvplus_orders WHERE owner_user_id=? ORDER BY created_at_ms DESC LIMIT 25"
    ).bind(userId).all();
    return reply({items:r.results||[]});
  }
  if(request.method==="GET"&&path==="/v1/tvplus/status"){
    const id=new URL(request.url).searchParams.get("orderId")||"";
    if(!UUID.test(id))return reply({error:"invalid_order"},400);
    let order=await env.TVPLUS_DB.prepare(
      "SELECT * FROM tvplus_orders WHERE order_id=? AND owner_user_id=?"
    ).bind(id,userId).first();
    if(!order)return reply({error:"not_found"},404);
    if(["awaiting_payment","paid"].includes(order.status)&&
      Date.now()-Number(order.last_payment_check_ms||0)>60000){
      const guarded=await env.TVPLUS_DB.prepare(
        "UPDATE tvplus_orders SET last_payment_check_ms=? WHERE order_id=? AND last_payment_check_ms<?"
      ).bind(Date.now(),id,Date.now()-60000).run();
      if(guarded.meta?.changes){
        ctx?.waitUntil(reconcileTvplusPayment(env,id,deps).catch(()=>{}));
      }
    }
    order=await env.TVPLUS_DB.prepare(
      "SELECT * FROM tvplus_orders WHERE order_id=? AND owner_user_id=?"
    ).bind(id,userId).first();
    return reply(await summary(env,order,deps.paymentCall,{showQr:true,showCode:true}));
  }
  return reply({error:"not_found"},404);
}

/**
 * Read-only credential/catalog probe. Triggered by the preexisting Worker cron.
 * Never calls /codes, never creates a payment, never records secrets or /me PII.
 * The result is admin-only D1 configuration, not a public endpoint.
 */
export async function tvplusCatalogProbe(env){
  const db=env.TVPLUS_DB;
  if(!db)return;
  const now=Date.now();
  const claim=await db.prepare(
    "INSERT INTO tvplus_settings(key,value,updated_at_ms) VALUES('catalog_probe_next_ms',?,?) "+
    "ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms "+
    "WHERE CAST(value AS INTEGER)<?"
  ).bind(String(now+30*60_000),now,now).run();
  if(Number(claim.meta?.changes||0)!==1)return;
  function clean(value,max=65){
    return typeof value==="string" ? value.replace(/[<>\r\n\t]/g," ").trim().slice(0,max) : null;
  }
  function n(value){return typeof value==="number"&&Number.isFinite(value)?value:null;}
  function array(value){return Array.isArray(value?.data)?value.data:Array.isArray(value)?value:[];}
  async function save(key,value){
    await db.prepare(
      "INSERT INTO tvplus_settings(key,value,updated_at_ms) VALUES(?,?,?) "+
      "ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms"
    ).bind(key,value,Date.now()).run();
  }
  let stage="me";
  try{
    const me=await omc(env,"/me");
    stage="periods";
    const periods=await omc(env,"/catalog/periods");
    stage="packages";
    const packages=await omc(env,"/catalog/packages");
    const p=array(periods).slice(0,35).map(x=>({
      periodIndex:n(x?.periodIndex),
      label:clean(x?.title||x?.name||x?.label||x?.duration),
      days:n(x?.days??(x?.periodType==="DAY"?x?.quantity:null)),months:n(x?.months),
      costCredits:n(x?.costCredits||x?.creditCost||x?.price)
    }));
    const catalog=array(packages).slice(0,40).map(x=>({
      id:n(x?.id),name:clean(x?.name||x?.title||x?.label),
      isDefault:x?.isDefault===true,
      creditCost:n(x?.costCredits||x?.creditCost||x?.price)
    }));
    const data={
      checkedAt:new Date().toISOString(),
      identityResponseOk:!!me && typeof me==="object",
      periods:p,packages:catalog,
      periodsCount:array(periods).length,packagesCount:array(packages).length,
      // These are not assertions of commercial resale or content licensing.
      rightsVerified:false,automaticCheckoutAuthorized:false
    };
    await save("catalog_probe_result",JSON.stringify(data));
    await save("catalog_probe_status","ok");
  }catch(e){
    // Do not store remote provider payloads or access credentials.
    const reason=String(e?.message||"unknown");
    const cls=/^provider_http_\d+$/.test(reason)?reason:
      reason==="provider_key_missing"?"provider_key_missing":
      reason==="provider_bad_json"?"provider_bad_json":
      reason==="provider_response_too_large"?"provider_response_too_large":
      /^provider_redirect_3\d\d_(?:same_host|external_host|unknown)$/.test(reason)?reason:
      /timeout|abort/i.test(reason)?"timeout":
      /redirect/i.test(reason)?"redirect":
      /fetch|network/i.test(reason)?"network":
      "unknown";
    await save("catalog_probe_status",stage+":"+cls);
    await save("catalog_probe_exception_type",
      String(e?.name||"Error").replace(/[^a-zA-Z]/g,"").slice(0,35));
  }
}

export async function tvplusScheduled(env,ctx,deps){
  if(!env.TVPLUS_DB)return;
  await tvplusCatalogProbe(env).catch(()=>{});
  ctx.waitUntil(fulfillSmartoneGift(env).catch(()=>{}));
  await env.NEW_ASAAS_DB?.prepare("UPDATE smartone_gift_claims SET status='needs_review',updated_at_ms=? WHERE status='fulfilling' AND updated_at_ms<?").bind(Date.now(),Date.now()-300000).run().catch(()=>{});
  const r=await env.TVPLUS_DB.prepare(
    "SELECT order_id FROM tvplus_orders WHERE status IN ('awaiting_payment','paid') "+
    "AND updated_at_ms>? ORDER BY updated_at_ms ASC LIMIT 5"
  ).bind(Date.now()-48*3600_000).all();
  for(const o of r.results||[])
    ctx.waitUntil(reconcileTvplusPayment(env,o.order_id,deps).catch(()=>{}));
}