// Independent Telegram sender. No public ingress, no legacy backend calls.
// Outbox is written only by trusted server-side producers, never by clients.
const MAX_ATTEMPTS=5;
const safeToken=t=>typeof t==="string"&&/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(t);
const normalizedToken=env=>{
 let t=typeof env.TELEGRAM_BOT_TOKEN==="string"?env.TELEGRAM_BOT_TOKEN.trim():"";
 if(/^bot\d+:/.test(t))t=t.slice(3);
 return t;
};
// Classify errors without ever persisting the URL, secret, response body or chat ID.
function errorKind(e){
 const m=String(e?.message||"").toLowerCase();
 if(e?.name==="TimeoutError"||e?.name==="AbortError")return "timeout";
 if(m.includes("dns"))return "dns";
 if(m.includes("tls")||m.includes("certificate")||m.includes("ssl"))return "tls";
 if(m.includes("redirect"))return "redirect";
 if(m.includes("not a function")||m.includes("undefined"))return "runtime_api";
 if(m.includes("disconnected")||m.includes("connection reset"))return "disconnected";
 if(m.includes("network")||m.includes("fetch failed"))return "network";
 return e?.name==="TypeError"?"type_error":"other";
}
async function telegramFetch(url,options={},ms=10000){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),ms);
 try{return await fetch(url,{...options,redirect:"manual",signal:c.signal});}
 finally{clearTimeout(timer);}
}
async function probe(env){
 const token=normalizedToken(env);
 if(!token)return {status:"missing_token"};
 if(!safeToken(token))return {status:"invalid_token_format"};
 let response;
 try{response=await telegramFetch("https://api.telegram.org/bot"+token+"/getMe",{method:"GET"});}
 catch(e){
  let reachability;
  try{const res=await telegramFetch("https://api.telegram.org/",{method:"GET"},5000);reachability={http:res.status};}
  catch(err){reachability={kind:errorKind(err)};}
  return {status:"getme_transport_error",kind:errorKind(e),reachability};
 }
 let body;try{body=await response.json()}catch{return {status:"getme_invalid_response",http:response.status}}
 if(!response.ok||body?.ok!==true||body?.result?.is_bot!==true)return {status:"getme_rejected",http:response.status};
 const target=await env.TELEGRAM_DB.prepare("SELECT chat_id FROM direct_telegram_targets WHERE enabled=1 LIMIT 1").first();
 if(!target||!safeTarget(target.chat_id))return {status:"no_valid_target"};
 try{
  const res=await telegramFetch("https://api.telegram.org/bot"+token+"/getChat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:target.chat_id})});
  const data=await res.json();
  return {status:res.ok&&data?.ok===true?"bot_and_chat_verified":"chat_rejected",http:res.status};
 }catch(e){return {status:"chat_transport_or_response_error"}}
}
const safeTarget=t=>typeof t==="string"&&/^-?\d{1,20}$/.test(t);
async function settle(db,id,status,now,error=null,messageId=null,next=null){
 return db.prepare("UPDATE direct_telegram_outbox SET status=?,completed_at_ms=?,last_error_code=?,provider_message_id=?,next_attempt_ms=COALESCE(?,next_attempt_ms) WHERE id=? AND status='sending'")
 .bind(status,status==="pending"?null:now,error,messageId,next,id).run();
}
export async function dispatch(env,send=fetch,now=Date.now){
 const db=env.TELEGRAM_DB;
 const token=normalizedToken(env);
 if(!db||!safeToken(token))return {status:"not_configured",sent:0};
 const flag=await db.prepare("SELECT value FROM service_meta WHERE key='direct_dispatch_enabled'").first();
 if(flag?.value!=="true")return {status:"disabled",sent:0};
 // Telegram sendMessage has no client idempotency key. Never retry ambiguous sends.
 const t=now();
 await db.prepare("UPDATE direct_telegram_outbox SET status='uncertain',completed_at_ms=?,last_error_code='stale_claim' WHERE status='sending' AND claimed_at_ms<?").bind(t,t-300000).run();
 let sent=0;
 for(let i=0;i<10;i++){
  // Atomic claim: concurrent scheduled executions cannot claim the same job.
  const job=await db.prepare("UPDATE direct_telegram_outbox SET status='sending',attempts=attempts+1,claimed_at_ms=? WHERE id=(SELECT o.id FROM direct_telegram_outbox o JOIN direct_telegram_targets a ON a.chat_id=o.chat_id AND a.enabled=1 WHERE o.status='pending' AND o.attempts<? AND o.next_attempt_ms<=? ORDER BY o.next_attempt_ms,o.created_at_ms LIMIT 1) AND status='pending' AND EXISTS(SELECT 1 FROM service_meta WHERE key='direct_dispatch_enabled' AND value='true') RETURNING id,chat_id,body,attempts").bind(now(),MAX_ATTEMPTS,now()).first();
  if(!job)break;
  if(!safeTarget(job.chat_id)||typeof job.body!=="string"||job.body.length<1||job.body.length>4096){
   await settle(db,job.id,"failed",now(),"invalid_job");continue;
  }
  // Recheck destination and gate before making an external request.
  const allowed=await db.prepare("SELECT 1 AS ok FROM direct_telegram_targets WHERE chat_id=? AND enabled=1 AND EXISTS(SELECT 1 FROM service_meta WHERE key='direct_dispatch_enabled' AND value='true')").bind(job.chat_id).first();
  if(!allowed){await settle(db,job.id,"failed",now(),"destination_disabled");continue;}
  let response,data;
  try {
   response=await send("https://api.telegram.org/bot"+token+"/sendMessage",{
    method:"POST",redirect:"error",headers:{"content-type":"application/json"},
    body:JSON.stringify({chat_id:job.chat_id,text:job.body,link_preview_options:{is_disabled:true}}),
    signal:AbortSignal.timeout(12000)
   });
   data=await response.json();
  }catch{await settle(db,job.id,"uncertain",now(),"transport_or_response_unknown");continue;}
  if(response.ok&&data?.ok===true&&Number.isSafeInteger(data?.result?.message_id)){
   await settle(db,job.id,"delivered",now(),null,String(data.result.message_id));sent++;continue;
  }
  if(response.status===429&&data?.ok===false&&data?.error_code===429){
   const wait=Math.max(30,Math.min(86400,Number(data.parameters?.retry_after)||60))*1000;
   if(job.attempts<MAX_ATTEMPTS)await settle(db,job.id,"pending",now(),"rate_limited",null,now()+wait);
   else await settle(db,job.id,"failed",now(),"rate_limit_exhausted");
   break;
  }
  if([400,401,403,404].includes(response.status)&&data?.ok===false&&data.error_code===response.status){
   await settle(db,job.id,"failed",now(),"telegram_"+response.status);
   if(response.status===401)break;
   continue;
  }
  await settle(db,job.id,"uncertain",now(),"provider_outcome_unknown");
 }
 return {status:"completed",sent};
}
export default {
 async fetch(){return new Response("Not found",{status:404,headers:{"cache-control":"no-store"}});},
 async scheduled(event,env,ctx){
  ctx.waitUntil((async()=>{
   const db=env.TELEGRAM_DB;if(!db)return;
   const write=async(status)=>db.prepare("INSERT INTO service_meta(key,value) VALUES('direct_last_tick',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({at:new Date().toISOString(),status})).run();
   await write("started");
   const previous=await db.prepare("SELECT value FROM service_meta WHERE key='direct_bot_probe'").first();
   let prior;try{prior=JSON.parse(previous?.value||"null")}catch{}
   if(!prior||Date.now()-Date.parse(prior.at)>300000){
    const result=await probe(env).catch(()=>({status:"probe_internal_error"}));
    await db.prepare("INSERT INTO service_meta(key,value) VALUES('direct_bot_probe',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({at:new Date().toISOString(),...result})).run();
   }
   let result;try{result=await dispatch(env)}catch{result={status:"internal_error",sent:0}}
   await write(result.status);
  })());
 }
};
