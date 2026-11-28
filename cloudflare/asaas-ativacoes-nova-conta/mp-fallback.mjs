// Independent fallback adapter. Never share subscription ledger or payment finalizers.
const BASE="https://api.mercadopago.com";
const ID=/^[0-9]{1,25}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function fallbackConfigured(env){return typeof env.MERCADOPAGO_ACCESS_TOKEN==="string"&&env.MERCADOPAGO_ACCESS_TOKEN.startsWith("APP_USR-")&&env.MP_FALLBACK_ENABLED==="true";}
export function asaasUnavailable(error){
 const code=String(error?.message||"");
 return /^gateway_http_(401|429|5\d\d)$/.test(code)||["TimeoutError","AbortError","TypeError"].includes(error?.name);
}
function id(v){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("mp_invalid_id");const s=String(v??"");if(!ID.test(s))throw Error("mp_invalid_id");return s;}
function reference(product,orderId){if(!["annual","activation","tvplus"].includes(product)||!UUID.test(orderId))throw Error("mp_invalid_reference");return "sm-"+product+"-"+orderId;}
async function request(env,path,{method="GET",body,key}={},fetcher=fetch){
 if(typeof env.MERCADOPAGO_ACCESS_TOKEN!=="string"||!env.MERCADOPAGO_ACCESS_TOKEN.startsWith("APP_USR-"))throw Error("mp_missing_production_secret");
 const response=await fetcher(BASE+path,{method,redirect:"error",headers:{Authorization:"Bearer "+env.MERCADOPAGO_ACCESS_TOKEN,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{}),...(key?{"X-Idempotency-Key":key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error("mp_http_"+response.status);
 return response.json();
}
export async function mpCollector(env,fetcher=fetch){
 const data=await request(env,"/users/me",{},fetcher);return id(data?.id);
}
export async function createFallbackPix(env,{product,orderId,amountCents,email,collectorId},fetcher=fetch){
 if(!fallbackConfigured(env)||!Number.isSafeInteger(amountCents)||amountCents<100||amountCents>999999||typeof email!=="string"||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("mp_invalid_order");
 const ref=reference(product,orderId),description=product==="annual"?"Stream Monitor - Licenca anual DNS":product==="tvplus"?"Stream Monitor - Codigo TV+ Express":"Stream Monitor - Licenca de aplicativo";
 const expiresAt=new Date(Date.now()+30*60000).toISOString();
 const p=await request(env,"/v1/payments",{method:"POST",key:ref,body:{transaction_amount:amountCents/100,description,payment_method_id:"pix",external_reference:ref,date_of_expiration:expiresAt,payer:{email},notification_url:"https://pagamentos.streammonitor.site/webhooks/mp-fallback"}},fetcher);
 validate(p,{product,orderId,amountCents,collectorId,paymentId:id(p?.id)});
 const td=p?.point_of_interaction?.transaction_data;
 if(!["pending","in_process"].includes(p.status)||typeof td?.qr_code!=="string"||td.qr_code.length<40||td.qr_code.length>4096)throw Error("mp_invalid_pix_response");
 return {paymentId:id(p.id),payload:td.qr_code,image:typeof td.qr_code_base64==="string"&&td.qr_code_base64.length<50000?td.qr_code_base64:null,expiresAt};
}
function validate(p,expected){
 if(id(p?.id)!==expected.paymentId||id(p?.collector_id)!==expected.collectorId||p?.external_reference!==reference(expected.product,expected.orderId)||p?.currency_id!=="BRL"||p?.payment_method_id!=="pix"||p?.live_mode!==true||typeof p?.transaction_amount!=="number"||Math.round(p.transaction_amount*100)!==expected.amountCents)throw Error("mp_payment_mismatch");
}
export async function verifyFallbackPix(env,expected,fetcher=fetch){
 const paymentId=id(expected.paymentId);const p=await request(env,"/v1/payments/"+paymentId,{},fetcher);
 validate(p,{...expected,paymentId});return {status:p.status,paid:p.status==="approved",refunded:["refunded","charged_back"].includes(p.status)};
}
