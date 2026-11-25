// Native activation notifications. Private producer; never calls Telegram or payment providers.
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const STATES=new Set(["activated","needs_review","failed","paid_pending_activation","refunded"]);
const APP_NAMES={"1704893631925x176586575932592640":"IBO PLAYER","1704894163703x920138830586853900":"BOB PLAYER","1704894303347x184932924313636160":"SMARTONE IPTV","1747326492093x423553348487348200":"9XTREAM 4K PLAYER","1704896223738x856982862427069300":"A PLUS PLAYER"};
export function activationJob(order,now,cutover){
 if(!order||!UUID.test(order.order_id)||!UUID.test(order.owner_user_id)||!STATES.has(order.status)||!Number.isSafeInteger(order.paid_at_ms)||order.paid_at_ms<=0||!Number.isSafeInteger(order.updated_at_ms)||order.updated_at_ms<cutover||order.updated_at_ms>now||!Number.isSafeInteger(cutover)||cutover<=0||!/^[-a-z0-9_]{1,64}$/i.test(order.supplier_state)||!/^[0-9A-F]{2}(?::[0-9A-F]{2}){5}$/.test(order.mac_normalized))return null;
 const prefix="STREAM MONITOR — ";
 const labels={activated:"ATIVAÇÃO CONFIRMADA",needs_review:"ATIVAÇÃO EM ANÁLISE",failed:"ATIVAÇÃO EM ANÁLISE",paid_pending_activation:order.supplier_state==="accepted"?"SOLICITAÇÃO ENVIADA":"PAGAMENTO CONFIRMADO",refunded:"PAGAMENTO ESTORNADO"};
 const text={activated:"Seu aplicativo foi ativado com sucesso!",needs_review:"Pix registrado; ativação em análise. Não pague novamente.",failed:"Pix registrado; ativação em análise. Não pague novamente.",paid_pending_activation:"Pix confirmado. Aguarde o resultado definitivo. Não pague novamente.",refunded:"O pedido está registrado como estornado. Confira o painel."};
 const key=order.order_id==="7ce8e57f-57e2-4031-9f92-e0cd1986470b"&&order.status==="needs_review"?"activation_paid_review:"+order.order_id+":v1":"app_activation_status:"+order.order_id+":"+order.status+":"+order.supplier_state;
 return {key,owner:order.owner_user_id,observed:order.updated_at_ms,body:prefix+labels[order.status]+"\n\nAplicativo: "+(APP_NAMES[order.app_id]||"Aplicativo solicitado")+"\nMAC: "+order.mac_normalized+"\n\n"+text[order.status]};
}
// The same D1 transaction creates both the outbox row and its tenant scope.
// Require a completed explicit legacy handoff, one unambiguous recipient,
// a freshly synced owner binding and an explicitly enabled destination.
export const ENQUEUE_SQL="INSERT OR IGNORE INTO direct_telegram_outbox(id,idempotency_key,chat_id,body,status,attempts,next_attempt_ms,created_at_ms) SELECT ?,?,r.chat_id,?,'pending',0,?,? FROM direct_telegram_channel_stage r JOIN direct_telegram_targets t ON t.chat_id=r.chat_id AND t.enabled=1 WHERE r.owner_id=? AND r.source_enabled=1 AND julianday(r.imported_at)>=julianday('now','-30 minutes') AND EXISTS(SELECT 1 FROM native_activation_handoff h WHERE h.id=1 AND h.enabled=1 AND h.legacy_drained=1 AND h.cutover_ms>0 AND h.cutover_ms<=?) AND EXISTS(SELECT 1 FROM service_meta WHERE key='production_direct_enabled' AND value='true') AND NOT EXISTS(SELECT 1 FROM direct_telegram_channel_stage other WHERE other.chat_id=r.chat_id AND other.owner_id<>r.owner_id AND other.source_enabled=1) AND (SELECT count(DISTINCT x.chat_id) FROM direct_telegram_channel_stage x WHERE x.owner_id=r.owner_id AND x.source_enabled=1)=1 AND NOT EXISTS(SELECT 1 FROM direct_telegram_legacy_receipts l WHERE l.idempotency_key=?) ORDER BY r.channel_id LIMIT 1 RETURNING id";
export const SCOPE_SQL="INSERT INTO direct_native_job_scope(job_id,owner_id,channel_id,created_at) SELECT o.id,?,r.channel_id,datetime('now') FROM direct_telegram_outbox o JOIN direct_telegram_channel_stage r ON r.chat_id=o.chat_id AND r.owner_id=? AND r.source_enabled=1 AND julianday(r.imported_at)>=julianday('now','-30 minutes') WHERE o.id=? AND o.idempotency_key=? ORDER BY r.channel_id LIMIT 1";
export async function enqueueNativeActivation(env,now=Date.now()){
 const db=env.TELEGRAM_DB;
 const control=await db.prepare("SELECT h.enabled,h.legacy_drained,h.cutover_ms FROM native_activation_handoff h WHERE h.id=1 AND EXISTS(SELECT 1 FROM service_meta WHERE key='production_direct_enabled' AND value='true')").first();
 if(control?.enabled!==1||control.legacy_drained!==1||!Number.isSafeInteger(control.cutover_ms)||control.cutover_ms<=0||control.cutover_ms>now)return {status:"disabled",queued:0};
 const result=await env.ACTIVATION_DB.prepare("SELECT order_id,owner_user_id,app_id,mac_normalized,status,supplier_state,paid_at_ms,updated_at_ms FROM pix_orders WHERE asaas_environment='production' AND paid_at_ms>0 AND updated_at_ms>=? AND updated_at_ms<=? AND status IN ('paid_pending_activation','activated','needs_review','refunded','failed') ORDER BY updated_at_ms DESC LIMIT 200").bind(Math.max(control.cutover_ms,now-7*86400000),now).all();
 let queued=0;
 for(const order of result.results||[]){
  const j=activationJob(order,now,control.cutover_ms);if(!j)continue;
  const id=crypto.randomUUID();
  const rs=await db.batch([db.prepare(ENQUEUE_SQL).bind(id,j.key,j.body,now,now,j.owner,j.observed,j.key),db.prepare(SCOPE_SQL).bind(j.owner,j.owner,id,j.key)]);
  if(rs[0]?.results?.length===1){if(rs[1]?.meta?.changes!==1)throw Error("scope_missing");queued++;}
 }
 return {status:"completed",queued};
}
