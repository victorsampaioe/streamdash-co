// API renewals: all writes are admin-only via the existing worker authorization.
const DAY=86400000;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const CID=/^(?:[A-Z]{6}-[A-Z0-9]{5}|[A-Z0-9]{12})$/;
const KEY=/^[a-z0-9-]{1,48}$/;
const localDay=(ms=Date.now())=>new Date(ms-10800000).toISOString().slice(0,10);
export function validDate(v){return typeof v==="string"&&DATE.test(v)&&Number.isFinite(Date.parse(v+"T12:00:00Z"))&&new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v;}
export function remaining(date,now=Date.now()){return validDate(date)?Math.round((Date.parse(date)-Date.parse(localDay(now)))/DAY):null;}
export function noticeBucket(days){return days===null||days>15?null:days<0?"overdue":days===0?"0":days<=1?"1":days<=3?"3":days<=7?"7":"15";}
export function whapiDate(value){const n=typeof value==="number"?value:typeof value==="string"&&/^\d{13}$/.test(value)?Number(value):NaN;return Number.isFinite(n)&&n>=1577836800000&&n<4102444800000?localDay(n):null;}
const clean=(v,n=100)=>String(v??"").trim().slice(0,n).replace(/[<>\u0000-\u001f]/g,"");
const read=async(db,key)=>(await db.prepare("SELECT value FROM api_renewal_meta_v1 WHERE key=?").bind(key).first())?.value;
const put=(db,key,value)=>db.prepare("INSERT INTO api_renewal_meta_v1(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key,String(value)).run();
const rows=async(db)=>(await db.prepare("SELECT * FROM api_renewals_v1 ORDER BY enabled DESC,name").all()).results||[];
const actual=r=>r.channel_id?r.provider_date:r.renewal_date;
async function enqueue(env,key,body){
 const meta=await env.TELEGRAM_DB.prepare("SELECT value FROM service_meta WHERE key='admin_purchase_alerts_v1'").first();
 let chat;try{chat=JSON.parse(meta?.value||"{}").chat_id;}catch{}
 if(!/^\d{5,20}$/.test(String(chat||"")))return false;
 const now=Date.now();
 await env.TELEGRAM_DB.prepare("INSERT OR IGNORE INTO direct_telegram_outbox(id,idempotency_key,chat_id,body,status,attempts,next_attempt_ms,created_at_ms) VALUES(?,?,?,?,'pending',0,?,?)").bind(crypto.randomUUID(),("api-renewal:"+key).slice(0,150),String(chat),body.slice(0,3500),now,now).run();
 return true;
}
async function updateHealth(db,id,health,detail,providerDate){
 if(providerDate!==undefined)await db.prepare("UPDATE api_renewals_v1 SET health=?,detail=?,checked_ms=?,provider_date=COALESCE(?,provider_date) WHERE id=?").bind(health,detail,Date.now(),providerDate,id).run();
 else await db.prepare("UPDATE api_renewals_v1 SET health=?,detail=?,checked_ms=? WHERE id=?").bind(health,detail,Date.now(),id).run();
}
async function readWhapi(env,id){
 if(!env.WHAPI_PARTNER_TOKEN||!CID.test(id||""))return {ok:false,error:"Canal ou credencial não configurado"};
 const response=await fetch("https://manager.whapi.cloud/channels/"+id,{headers:{Authorization:"Bearer "+env.WHAPI_PARTNER_TOKEN,Accept:"application/json"},signal:AbortSignal.timeout(10000),redirect:"error"});
 const d=await response.json().catch(()=>null);
 if(!response.ok)return {ok:false,error:"Consulta Whapi HTTP "+response.status};
 const date=whapiDate(d?.activeTill);
 return {ok:!!date,date,name:clean(d?.name),error:date?"":"Fornecedor não informou validade verificável"};
}
async function sync(env){
 const db=env.WAPRO_DB;
 const whapi=await db.prepare("SELECT channel_id FROM api_renewals_v1 WHERE id='whapi' AND enabled=1").first();
 if(whapi?.channel_id){
  try{const r=await readWhapi(env,whapi.channel_id);await updateHealth(db,"whapi",r.ok?"ok":"unknown",r.ok?"Validade informada pela Whapi; não verifica conexão do WhatsApp.":r.error,r.date||null);}
  catch{await updateHealth(db,"whapi","unknown","Não foi possível consultar a validade na Whapi.");}
 }
 if(env.RENEWAL_SPORTS_KV){
  try{const v=await env.RENEWAL_SPORTS_KV.get("tropa:v1:validation",{type:"json"});const ts=Date.parse(v?.checkedAt||"");
   const report=Array.isArray(v?.report)?v.report.filter(x=>x.sport==="football"||x.sport==="ufc"):[];
   const fresh=Number.isFinite(ts)&&Date.now()-ts<3600000&&report.length>0;
   const health=!fresh?"unknown":report.every(x=>x.ok===true)?"ok":"error";
   await updateHealth(db,"tropa",health,!fresh?"Validação esportiva ausente ou desatualizada.":health==="ok"?"Consultas de futebol e UFC aprovadas. Vencimento não informado.":"Uma ou mais consultas esportivas falharam.");
  }catch{await updateHealth(db,"tropa","unknown","Não foi possível consultar o monitor esportivo.");}
 }
}
export async function runApiRenewals(env,force=false){
 const db=env.WAPRO_DB,now=Date.now();
 const last=Number(await read(db,"last_run_ms")||0);
 if(!force&&now-last<30*60000)return "cached";
 // Do not claim completion until checks and outbox inserts have succeeded.
 await sync(env);
 let queued=0;
 for(const r of await rows(db)){
  if(!r.enabled)continue;
  const date=actual(r),days=remaining(date,now),bucket=noticeBucket(days);
  if(bucket!==null){
   const when=days<0?"venceu há "+Math.abs(days)+" dia(s)":days===0?"vence hoje":days===1?"vence amanhã":"vence em "+days+" dias";
   const suffix=r.channel_id&&r.health!=="ok"?"\nA data é a última validade conhecida; confirme com o fornecedor.":"";
   if(await enqueue(env,r.id+":"+date+":"+bucket+(bucket==="overdue"?":"+localDay(now):""),"⚠️ STREAM MONITOR — RENOVAÇÃO DE API\n\n"+r.name+" "+when+" ("+date.split("-").reverse().join("/")+")."+suffix+"\nConfira a renovação para evitar interrupções.\nhttps://streammonitor.site/app/admin"))queued++;
  }
  if(r.health==="error"){
   await enqueue(env,r.id+":health:"+localDay(now),"⚠️ STREAM MONITOR — FALHA DE API\n\n"+r.name+"\n"+r.detail+"\nConfira o painel administrativo.");
  }
 }
 await put(db,"last_run_ms",now);
 return {checkedAt:now,queuedOrAlreadyQueued:queued};
}
export async function apiRenewalsAdmin(env,path,method,body){
 const db=env.WAPRO_DB;
 if(path==="/v1/pro/admin/api-renewals/channels"&&method==="GET"){
  if(!env.WHAPI_PARTNER_TOKEN)return {ok:false,error:"Token de parceiro não configurado."};
  const res=await fetch("https://manager.whapi.cloud/channels/list?count=100&offset=0",{headers:{Authorization:"Bearer "+env.WHAPI_PARTNER_TOKEN,Accept:"application/json"},signal:AbortSignal.timeout(10000),redirect:"error"});
  const data=await res.json().catch(()=>null);if(!res.ok)return {ok:false,error:"Whapi HTTP "+res.status};
  const list=Array.isArray(data)?data:Array.isArray(data?.channels)?data.channels:Array.isArray(data?.items)?data.items:Array.isArray(data?.data)?data.data:[];
  return {ok:true,channels:list.map(c=>({id:clean(c.id||c.channelId||c.channel_id,32),name:clean(c.name,100),date:whapiDate(c.activeTill)})).filter(c=>CID.test(c.id)).slice(0,100)};
 }
 if(path==="/v1/pro/admin/api-renewals/save"&&method==="POST"){
  const id=String(body?.id||""),name=clean(body?.name,100),service=clean(body?.service,140);
  const date=body?.date||null,cost=body?.costCents??null,channel=id==="whapi"?String(body?.channelId||""):null;
  if(!KEY.test(id)||!name||!service||(date!==null&&!validDate(date))||(cost!==null&&(!Number.isInteger(cost)||cost<0||cost>100000000))||(channel&&!CID.test(channel)))return {ok:false,error:"Dados de cadastro inválidos."};
  const old=await db.prepare("SELECT channel_id,provider_date FROM api_renewals_v1 WHERE id=?").bind(id).first();
  let confirmed=null;
  if(channel&&channel!==old?.channel_id){const r=await readWhapi(env,channel).catch(()=>({ok:false,error:"Consulta indisponível"}));if(!r.ok)return {ok:false,error:r.error};confirmed=r.date;}
  await db.prepare("INSERT INTO api_renewals_v1(id,name,service,renewal_date,cost_cents,channel_id,provider_date,enabled,updated_ms) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,service=excluded.service,renewal_date=excluded.renewal_date,cost_cents=excluded.cost_cents,channel_id=excluded.channel_id,provider_date=CASE WHEN api_renewals_v1.channel_id IS excluded.channel_id THEN api_renewals_v1.provider_date ELSE excluded.provider_date END,enabled=excluded.enabled,updated_ms=excluded.updated_ms").bind(id,name,service,date,cost,channel||null,confirmed,body.enabled===false?0:1,Date.now()).run();
  return {ok:true};
 }
 if(path==="/v1/pro/admin/api-renewals/check"&&method==="POST"){await runApiRenewals(env,true);return {ok:true};}
 if(path==="/v1/pro/admin/api-renewals"&&method==="GET"){
  const meta=await env.TELEGRAM_DB.prepare("SELECT value FROM service_meta WHERE key='admin_purchase_alerts_v1'").first();let alertReady=false;try{alertReady=/^\d{5,20}$/.test(String(JSON.parse(meta?.value||"{}").chat_id||""));}catch{}
  return {ok:true,alertReady,lastRun:Number(await read(db,"last_run_ms")||0)||null,items:(await rows(db)).map(r=>({...r,date:actual(r),days:remaining(actual(r)),source:r.channel_id?"whapi":r.renewal_date?"manual":"unknown"}))};
 }
 return {ok:false,error:"Operação inválida."};
}
