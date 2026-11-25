// Private read-only fallback for notifications missed by the provider. No charges, no entitlement changes.
export function classifyPending(record,row,merchant){
 const id=/^\d{1,30}$/, uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 if(!record||!row||!uuid.test(row.payment_id)||!id.test(String(row.provider_payment_id))||!id.test(String(merchant)))return "invalid";
 if(String(record.id)!==String(row.provider_payment_id)||record.external_reference!==row.payment_id)return "identity_mismatch";
 if(String(record.collector_id)!==String(merchant)||record.live_mode!==true)return "merchant_mismatch";
 if(record.payment_method_id!=="pix"||record.currency_id!=="BRL")return "method_mismatch";
 const c=typeof record.transaction_amount==="number"?record.transaction_amount*100:NaN;
 if(!Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0||!Number.isFinite(c)||Math.abs(c-Math.round(c))>1e-6||Math.round(c)!==row.amount_cents)return "amount_mismatch";
 if(record.status==="approved")return "would_confirm";
 if(["pending","authorized","in_process","in_mediation"].includes(record.status))return "pending";
 if(["cancelled","rejected","refunded","charged_back"].includes(record.status))return "status_review";
 return "unknown_status";
}
export async function reconcilePendingShadow(env){
 const db=env.MIGRATION_DB;
 if(!db||!env.MERCADOPAGO_ACCESS_TOKEN||!env.MERCADOPAGO_WEBHOOK_SECRET)return;
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return;
 const now=Date.now();
 const ready=await db.prepare("SELECT status,checked_at FROM migration_mp_readiness WHERE id=1").first();
 if(ready?.status!=="sample_verified"||!Number.isFinite(Date.parse(ready.checked_at))||now-Date.parse(ready.checked_at)<-60000||now-Date.parse(ready.checked_at)>7200000)return;
 const pin=await db.prepare("SELECT collector_id FROM migration_mp_merchant_pin WHERE id=1").first();
 if(!/^\d{1,30}$/.test(pin?.collector_id||""))return;
 const fresh=await db.prepare("SELECT count(*) n FROM migration_module_audit WHERE module IN ('auto_shadow_payments','auto_shadow_payment_finance') AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").first();
 if(fresh?.n!==2)return;
 const rows=await db.prepare("SELECT p.payment_id,p.provider_payment_id,p.amount_cents,p.source_updated_at FROM migration_payments_stage p LEFT JOIN migration_mp_pending_observations o ON o.payment_id=p.payment_id WHERE p.provider='mercadopago' AND p.status='pending' AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='payments' AND t.source_id=p.payment_id) AND (o.payment_id IS NULL OR o.source_version<>p.source_updated_at OR o.next_check_at_ms<=?) ORDER BY COALESCE(o.checked_at_ms,0),p.source_updated_at LIMIT 5").bind(now).all();
 if(!rows.success)return;
 for(const row of rows.results||[]){
  let decision="missing_provider_id";
  if(/^\d{1,30}$/.test(String(row.provider_payment_id||""))){
   const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
   try{
    const response=await fetch("https://api.mercadopago.com/v1/payments/"+row.provider_payment_id,{method:"GET",headers:{Authorization:"Bearer "+env.MERCADOPAGO_ACCESS_TOKEN,Accept:"application/json"},redirect:"manual",signal:controller.signal});
    decision=response.ok?classifyPending(await response.json(),row,pin.collector_id):"provider_http_"+response.status;
   }catch{decision="provider_unavailable";}finally{clearTimeout(timer);}
  }
  const next=now+(decision==="pending"?15:60)*60000;
  await db.prepare("INSERT INTO migration_mp_pending_observations(payment_id,source_version,decision,checked_at_ms,next_check_at_ms) SELECT p.payment_id,p.source_updated_at,?,?,? FROM migration_payments_stage p WHERE p.payment_id=? AND p.source_updated_at=? AND p.status='pending' ON CONFLICT(payment_id) DO UPDATE SET source_version=excluded.source_version,decision=excluded.decision,checked_at_ms=excluded.checked_at_ms,next_check_at_ms=excluded.next_check_at_ms WHERE migration_mp_pending_observations.checked_at_ms<excluded.checked_at_ms").bind(decision,now,next,row.payment_id,row.source_updated_at).run();
 }
}
