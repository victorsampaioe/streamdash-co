// Server-only V3Pay adapter. Never log credentials, customer data or raw responses.
const BASE="https://api.v3pay.com.br/v1";
const ORDER_ID=/^[1-9][0-9]{0,19}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const STATUSES=new Set(["pending","paid","expired","refunded","canceled"]);

export function providerOrderId(value){
 if(typeof value==="number"&&!Number.isSafeInteger(value))throw Error("v3pay_invalid_order_id");
 const id=String(value??"");if(!ORDER_ID.test(id))throw Error("v3pay_invalid_order_id");return id;
}
export function checkoutUrl(value,expectedId){
 if(typeof value!=="string"||value.length>2048)throw Error("v3pay_invalid_checkout");
 const u=new URL(value);
 if(u.protocol!=="https:"||u.hostname!=="app.v3pay.com.br"||u.port||u.username||u.password||
    u.pathname!=="/payment"||u.searchParams.getAll("order_id").length!==1||
    u.searchParams.get("order_id")!==expectedId||u.hash)throw Error("v3pay_invalid_checkout");
 return u.href;
}
function cents(value){
 if(typeof value!=="string"&&typeof value!=="number")throw Error("v3pay_invalid_amount");
 const s=String(value);if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(s))throw Error("v3pay_invalid_amount");
 const [whole,fraction=""]=s.split(".");
 return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}
function token(env){
 const value=env.V3PAY_API_TOKEN;
 if(typeof value!=="string"||value.trim().length<16)throw Error("v3pay_not_configured");
 return value.trim();
}
async function request(env,path,method,body,fetcher){
 const res=await fetcher(BASE+path,{method,redirect:"error",cache:"no-store",
  headers:{Authorization:"Bearer "+token(env),Accept:"application/json",
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error("v3pay_http_"+res.status);
 const data=await res.json().catch(()=>null);
 if(!data||typeof data!=="object"||Array.isArray(data))throw Error("v3pay_invalid_response");
 return data;
}
function safeCustomer(customer){
 const result={};
 for(const field of ["name","email","phone","document"]){
  const value=customer?.[field];
  if(typeof value==="string"&&value.trim()&&value.length<=200)result[field]=value.trim();
 }
 return result;
}
export async function createV3PayOrder(env,{internalId,amountCents,description,customer},fetcher=fetch){
 if(!UUID.test(internalId)||!Number.isSafeInteger(amountCents)||amountCents<100||amountCents>999999||
    typeof description!=="string"||!description.trim()||description.length>160)throw Error("v3pay_invalid_local_order");
 const body={amount:amountCents/100,description,external_reference:internalId,origin:"Stream Monitor",
  customer:safeCustomer(customer),metadata:{order_id:internalId}};
 // Never automatically repeat an ambiguous POST: no provider idempotency guarantee was documented.
 const data=await request(env,"/orders","POST",body,fetcher);
 const id=providerOrderId(data.order_id);
 if(data.status!=="pending")throw Error("v3pay_unexpected_create_status");
 return {id,status:"pending",checkoutUrl:checkoutUrl(data.checkout_url,id)};
}
export async function verifyV3PayOrder(env,expected,fetcher=fetch){
 const id=providerOrderId(expected.providerOrderId);
 if(!UUID.test(expected.internalId)||!Number.isSafeInteger(expected.amountCents))throw Error("v3pay_invalid_local_order");
 const data=await request(env,"/orders/"+id,"GET",undefined,fetcher);
 // No webhook body, metadata alone, checkout redirect or customer assertion can authorize delivery.
 if(providerOrderId(data.order_id)!==id||data.external_reference!==expected.internalId||
    cents(data.amount)!==expected.amountCents||!STATUSES.has(data.status))throw Error("v3pay_order_mismatch");
 if(data.metadata?.order_id!=null&&data.metadata.order_id!==expected.internalId)throw Error("v3pay_metadata_mismatch");
 if(data.currency!=null&&data.currency!=="BRL")throw Error("v3pay_currency_mismatch");
 return {id,internalId:expected.internalId,amountCents:expected.amountCents,status:data.status};
}
// Only extract an ID. Status in an untrusted callback is never used to release access.
export function webhookOrderId(body){
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("v3pay_invalid_webhook");
 const candidates=[body.order_id,body.data?.order_id,body.order?.order_id,body.data?.order?.order_id].filter(v=>v!=null);
 if(!candidates.length)throw Error("v3pay_missing_order_id");
 const ids=candidates.map(providerOrderId);if(new Set(ids).size!==1)throw Error("v3pay_conflicting_order_ids");return ids[0];
}
