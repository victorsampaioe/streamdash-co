// Private read-only provider reconciliation. Never creates charges or changes entitlements.
const ID=/^\d{1,30}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const decimalCents=v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<0.000001?Math.round(v*100):null;
export function validateProviderRecord(p,row,merchant){
 if(!p||!row||!UUID.test(row.payment_id)||!ID.test(String(row.provider_payment_id))||!ID.test(String(merchant)))return "invalid_record";
 if(String(p.id)!==String(row.provider_payment_id)||p.external_reference!==row.payment_id)return "identity_mismatch";
 if(String(p.collector_id)!==String(merchant)||p.live_mode!==true)return "merchant_mismatch";
 if(p.payment_method_id!=="pix"||p.currency_id!=="BRL")return "method_mismatch";
 if(decimalCents(p.transaction_amount)!==row.amount_cents)return "amount_mismatch";
 if(p.status!==row.status)return "status_mismatch";
 return "matched";
}
export async function reconcileProvider(env){
 const db=env.MIGRATION_DB,at=new Date().toISOString();
 const save=(status,checked=0,matched=0)=>db.prepare("INSERT OR REPLACE INTO migration_mp_readiness(id,status,checked_count,matched_count,checked_at) VALUES(1,?,?,?,?)").bind(status,checked,matched,at).run();
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return;
 if(!env.MERCADOPAGO_ACCESS_TOKEN||!env.MERCADOPAGO_WEBHOOK_SECRET){await save("credentials_missing");return}
 const previous=await db.prepare("SELECT status,checked_at FROM migration_mp_readiness WHERE id=1").first();
 if(previous&&previous.status!=="credentials_missing"&&Date.now()-Date.parse(previous.checked_at)<3600000)return;
 const pin=await db.prepare("SELECT collector_id FROM migration_mp_merchant_pin WHERE id=1").first();
 if(!pin||!ID.test(pin.collector_id)){await save("merchant_not_pinned");return}
 const fresh=await db.prepare("SELECT count(*) n FROM migration_module_audit WHERE module IN ('auto_shadow_payments','auto_shadow_payment_finance') AND status='metadata_synced' AND source_count=edge_count AND last_checked_at>=datetime('now','-30 minutes')").first();
 if(fresh?.n!==2){await save("source_stale");return}
 const query=status=>db.prepare("SELECT p.payment_id,p.provider_payment_id,p.amount_cents,p.status FROM migration_payments_stage p WHERE p.provider='mercadopago' AND p.status=? AND p.amount_cents>0 AND p.provider_payment_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='payments' AND t.source_id=p.payment_id) ORDER BY p.source_updated_at DESC LIMIT 3").bind(status).all();
 const rows=[...(await query("approved")).results,...(await query("cancelled")).results];
 if(rows.length<1){await save("no_reference_payments");return}
 let checked=0,matched=0;
 for(const row of rows){
  if(!ID.test(String(row.provider_payment_id))){await save("invalid_reference",checked,matched);return}
  try{
   const res=await fetch("https://api.mercadopago.com/v1/payments/"+row.provider_payment_id,{headers:{Authorization:"Bearer "+env.MERCADOPAGO_ACCESS_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000)});
   if(!res.ok){await save("provider_http_"+res.status,checked,matched);return}
   const record=await res.json();checked++;
   if(validateProviderRecord(record,row,pin.collector_id)==="matched")matched++;
  }catch{await save("provider_unavailable",checked,matched);return}
 }
 await save(checked===matched?"sample_verified":"sample_mismatch",checked,matched);
}
