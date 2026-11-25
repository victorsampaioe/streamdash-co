// Private staging webhook consumer: consult the provider, never apply money.
// A signed notification is a wake-up signal, not payment authorization.
const ID=/^\d{1,30}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const STATUS=new Set(["pending","approved","rejected","cancelled","refunded","charged_back","authorized","in_process","in_mediation"]);
export function classifyPayment(record,row,merchant){
 if(!record||!row||!UUID.test(row.payment_id)||!ID.test(String(row.provider_payment_id))||!ID.test(String(merchant)))return "invalid";
 if(String(record.id)!==String(row.provider_payment_id)||record.external_reference!==row.payment_id)return "identity_mismatch";
 if(String(record.collector_id)!==String(merchant)||record.live_mode!==true)return "merchant_mismatch";
 if(record.payment_method_id!=="pix"||record.currency_id!=="BRL")return "method_mismatch";
 const cents=typeof record.transaction_amount==="number"?record.transaction_amount*100:NaN;
 if(!Number.isFinite(cents)||!Number.isSafeInteger(Math.round(cents))||Math.abs(cents-Math.round(cents))>1e-6||Math.round(cents)!==row.amount_cents||row.amount_cents<=0)return "amount_mismatch";
 if(!STATUS.has(record.status))return "unknown_status";
 if(record.status==="approved"&&row.status==="pending")return "would_confirm";
 if(["refunded","charged_back"].includes(record.status)&&row.status==="approved")return "would_refund";
 if(record.status===row.status)return "matched";
 return "status_review";
}
export async function reconcileWebhookInbox(env){
 const db=env.MIGRATION_DB;
 if(!db||!env.MERCADOPAGO_ACCESS_TOKEN||!env.MERCADOPAGO_WEBHOOK_SECRET)return;
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return;
 const pin=await db.prepare("SELECT collector_id FROM migration_mp_merchant_pin WHERE id=1").first();
 if(!pin||!ID.test(pin.collector_id))return;
 const ready=await db.prepare("SELECT status,checked_at FROM migration_mp_readiness WHERE id=1").first();
 if(ready?.status!=="sample_verified"||Date.now()-Date.parse(ready.checked_at)>7200000)return;
 const fresh=await db.prepare("SELECT count(*) n FROM migration_module_audit WHERE module IN ('auto_shadow_payments','auto_shadow_payment_finance') AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at)>=julianday('now','-30 minutes')").first();
 if(fresh?.n!==2)return;
 const now=Date.now();
 const rs=await db.prepare("SELECT i.request_id,i.payment_id,i.payload_sha256 FROM migration_finance_webhook_inbox i LEFT JOIN migration_mp_event_observations o ON o.request_id=i.request_id AND o.provider_payment_id=i.payment_id WHERE i.provider='mercadopago' AND i.received_at_ms>? AND (o.request_id IS NULL OR (o.retry_after_ms IS NOT NULL AND o.retry_after_ms<=? AND o.attempts<5)) ORDER BY i.received_at_ms LIMIT 8").bind(now-7*86400000,now).all();
 for(const i of rs.results||[]){
  let decision="invalid",internal=null,retry=null,providerStatus=null;
  if(ID.test(i.payment_id)){
   const rows=await db.prepare("SELECT p.payment_id,p.provider_payment_id,p.amount_cents,p.status FROM migration_payments_stage p WHERE p.provider='mercadopago' AND p.provider_payment_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='payments' AND t.source_id=p.payment_id) LIMIT 2").bind(i.payment_id).all();
   if(rows.results?.length===1){
    const row=rows.results[0];internal=row.payment_id;
    try{
     const res=await fetch("https://api.mercadopago.com/v1/payments/"+i.payment_id,{headers:{Authorization:"Bearer "+env.MERCADOPAGO_ACCESS_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000)});
     if(!res.ok){decision="provider_http_"+res.status;retry=now+15*60000;}
     else {const record=await res.json();decision=classifyPayment(record,row,pin.collector_id);providerStatus=STATUS.has(record.status)?record.status:null;}
    }catch{decision="provider_unavailable";retry=now+15*60000;}
   }else{decision=rows.results?.length===0?"not_mirrored":"ambiguous_reference";retry=now+15*60000;}
  }
  await db.prepare("INSERT INTO migration_mp_event_observations(request_id,provider_payment_id,payload_sha256,internal_payment_id,decision,provider_status,attempts,retry_after_ms,checked_at) VALUES(?,?,?,?,?,?,1,?,?) ON CONFLICT(request_id,provider_payment_id) DO UPDATE SET internal_payment_id=excluded.internal_payment_id,decision=excluded.decision,provider_status=excluded.provider_status,attempts=migration_mp_event_observations.attempts+1,retry_after_ms=excluded.retry_after_ms,checked_at=excluded.checked_at WHERE migration_mp_event_observations.payload_sha256=excluded.payload_sha256 AND migration_mp_event_observations.retry_after_ms IS NOT NULL AND migration_mp_event_observations.retry_after_ms<=? AND migration_mp_event_observations.attempts<5").bind(i.request_id,i.payment_id,i.payload_sha256,internal,decision,providerStatus,retry,new Date(now).toISOString(),now).run();
 }
}
