/**
 * Stream Monitor — Mercado Pago Webhook STAGING.
 *
 * This worker cannot credit accounts, activate subscriptions, send Telegram
 * or acknowledge real money in production. It is disabled from public routes.
 * When future credentials are provided, signed events can be recorded once
 * for reconciliation, but processing stays intentionally disabled.
 */
const H={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:H});
const enc=new TextEncoder();
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");

export async function verifyMpSignature(request,secret,now=Date.now()){
 if(!secret||typeof secret!=="string")return null;
 const id=new URL(request.url).searchParams.get("data.id")||"";
 const reqId=request.headers.get("x-request-id")||"";
 const signature=request.headers.get("x-signature")||"";
 if(!/^\d{1,32}$/.test(id)||!reqId||reqId.length>200||signature.length>350)return null;
 const entries=Object.fromEntries(signature.split(",").map(v=>{
  const i=v.indexOf("=");return i>0?[v.slice(0,i).trim(),v.slice(i+1).trim()]:["",""];
 }));
 const ts=entries.ts||"",signed=entries.v1||"";
 if(!/^\d{10,13}$/.test(ts)||!/^[0-9a-f]{64}$/i.test(signed))return null;
 const n=Number(ts),ms=ts.length===10?n*1000:n;
 if(!Number.isSafeInteger(ms)||Math.abs(now-ms)>10*60_000)return null;
 const manifest="id:"+id.toLowerCase()+";request-id:"+reqId+";ts:"+ts+";";
 const key=await crypto.subtle.importKey(
  "raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]
 );
 const digest=Uint8Array.from(signed.match(/.{2}/g)||[],x=>parseInt(x,16));
 const verified=await crypto.subtle.verify("HMAC",key,digest,enc.encode(manifest));
 return verified?{id,requestId:reqId}:null;
}

export default{
 async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==="GET"&&url.pathname==="/health")
   return json({ok:true,mode:"STAGING_ONLY",cutover:false,financial_writes:false});
  if(url.pathname!=="/webhooks/mercadopago")return json({error:"not_found"},404);
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!env.MIGRATION_DB)return json({error:"db_not_configured"},503);
  const cutover=await env.MIGRATION_DB.prepare(
   "SELECT enabled FROM migration_cutover_control WHERE id=1"
  ).first();
  if(cutover?.enabled!==0)return json({error:"gate_blocked"},503);
  // Never accept events when the provider signing secret or lookup token
  // are absent. Both must be installed in Cloudflare (not source code).
  if(!env.MERCADOPAGO_WEBHOOK_SECRET||!env.MERCADOPAGO_ACCESS_TOKEN)
    return json({error:"provider_credentials_not_configured"},503);
  const length=Number(request.headers.get("content-length")||0);
  if(length>8192)return json({error:"payload_too_large"},413);
  const raw=await request.text();
  if(raw.length>8192)return json({error:"payload_too_large"},413);
  let body;
  try{body=JSON.parse(raw)}catch{return json({error:"invalid_payload"},400)}
  if(!body||typeof body!=="object"||Array.isArray(body))return json({error:"invalid_payload"},400);
  const verified=await verifyMpSignature(request,env.MERCADOPAGO_WEBHOOK_SECRET);
  if(!verified)return json({error:"invalid_signature"},401);
  if(body.type&&body.type!=="payment")return json({ok:true,ignored:true,mode:"STAGING_ONLY"});
  if(body?.data?.id!=null&&String(body.data.id)!==verified.id)
    return json({error:"payment_id_mismatch"},400);
  const payloadHash=hex(await crypto.subtle.digest("SHA-256",enc.encode(raw)));
  const result=await env.MIGRATION_DB.prepare(
   "INSERT OR IGNORE INTO migration_finance_webhook_inbox "+
   "(provider,request_id,payment_id,payload_sha256,received_at_ms,processed) "+
   "VALUES('mercadopago',?,?,?,?,0)"
  ).bind(verified.requestId,verified.id,payloadHash,Date.now()).run();
  return json({ok:true,accepted:!!result.meta?.changes,mode:"STAGING_ONLY",financial_writes:false},202);
 }
};
