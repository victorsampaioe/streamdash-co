// Read-only financial API; no payment creation, credits mutation or production entitlement.
const freshModules=["auto_shadow_profiles","auto_shadow_auth_users","auto_shadow_roles","auto_shadow_subscriptions","auto_shadow_payments","auto_shadow_payment_finance","auto_shadow_reseller_wallet","auto_shadow_reseller_credit_history","auto_shadow_credit_history"];
const fresh=async db=>{
 const rows=await db.prepare("SELECT module,status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module IN ("+freshModules.map(()=>"?").join(",")+")").bind(...freshModules).all();
 return rows.success===true&&rows.results.length===freshModules.length&&rows.results.every(r=>r.status==="metadata_synced"&&r.source_count===r.edge_count&&Number.isFinite(Date.parse(r.last_checked_at.replace(" ","T")+"Z"))&&Date.now()-Date.parse(r.last_checked_at.replace(" ","T")+"Z")<30*60000);
};
const active=(resource,id)=>"NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='"+resource+"' AND t.source_id="+id+")";
const paymentJoin="migration_payments_stage p JOIN migration_payment_finance_stage f ON f.payment_id=p.payment_id AND f.user_id=p.user_id AND julianday(f.source_updated_at)=julianday(p.source_updated_at)";
const paymentFilter=active("payments","p.payment_id")+" AND "+active("payment_finance","f.payment_id");
export const summarySql="WITH paid AS (SELECT p.user_id,p.payment_id,p.amount_cents,p.paid_at,f.plan,f.payment_type FROM "+paymentJoin+" WHERE "+paymentFilter+" AND p.status='approved' AND p.amount_cents>0 AND p.paid_at IS NOT NULL), subs AS (SELECT DISTINCT s.user_id FROM migration_subscriptions_stage s WHERE s.status='active' AND julianday(s.expires_at)>julianday('now') AND "+active("subscriptions","s.subscription_id")+" AND s.plan IN ('monthly','quarterly','yearly')), resellers AS (SELECT DISTINCT w.reseller_id AS user_id FROM migration_reseller_wallet_stage w WHERE w.credits>0 AND "+active("reseller_wallet","w.wallet_id")+" AND EXISTS(SELECT 1 FROM paid p WHERE p.user_id=w.reseller_id AND p.payment_type='subscription' AND p.plan GLOB 'credits_[0-9]*')), customers AS (SELECT user_id FROM subs UNION SELECT user_id FROM resellers) SELECT (SELECT COUNT(*) FROM migration_users_stage u WHERE "+active("profiles","u.user_id")+") total_users,(SELECT COUNT(*) FROM subs) active_subscribers,(SELECT COUNT(*) FROM resellers) active_paid_resellers,(SELECT COUNT(*) FROM customers) unique_active_paying,(SELECT COUNT(*) FROM paid) approved_payments,(SELECT COALESCE(SUM(amount_cents),0) FROM paid) approved_revenue_cents";
export async function handleFinanceRead(path,db,userId){
 if(!["/v1/account/finance","/v1/admin/summary"].includes(path))return null;
 if(path==="/v1/admin/summary"){
  const role=await db.prepare("SELECT 1 ok FROM migration_roles_stage r WHERE r.user_id=? AND r.role='admin' AND "+active("roles","r.user_id||':'||r.role")).bind(userId).first();
  if(!role)return {status:403,body:{error:"forbidden"}};
 }
 if(!await fresh(db))return {status:503,body:{error:"finance_snapshot_stale"}};
 const unmatched=await db.prepare("SELECT count(*) n FROM migration_payments_stage p LEFT JOIN migration_payment_finance_stage f ON f.payment_id=p.payment_id AND f.user_id=p.user_id AND julianday(f.source_updated_at)=julianday(p.source_updated_at) AND "+active("payment_finance","f.payment_id")+" WHERE "+active("payments","p.payment_id")+" AND f.payment_id IS NULL").first();
 if(unmatched?.n!==0)return {status:503,body:{error:"finance_snapshot_inconsistent"}};
 if(path==="/v1/admin/summary"){
  const stats=await db.prepare(summarySql).first();
  return {status:200,body:{ok:true,mode:"STAGING_READ_ONLY",stats}};
 }
 const result=await db.batch([
 db.prepare("SELECT w.credits,w.updated_at FROM migration_reseller_wallet_stage w WHERE w.reseller_id=? AND "+active("reseller_wallet","w.wallet_id")).bind(userId),
 db.prepare("SELECT h.transaction_id,h.amount,h.type,h.created_at FROM migration_reseller_credit_history_stage h WHERE h.user_id=? AND "+active("reseller_credit_history","h.transaction_id")+" ORDER BY h.created_at DESC LIMIT 100").bind(userId),
 db.prepare("SELECT h.transaction_id,h.amount,h.type,h.created_at FROM migration_credit_history_stage h WHERE h.user_id=? AND "+active("credit_history","h.transaction_id")+" ORDER BY h.created_at DESC LIMIT 100").bind(userId),
 db.prepare("SELECT p.payment_id,p.status,p.amount_cents,p.paid_at,f.plan,f.payment_type,f.currency,f.gross_amount_cents,f.referral_discount_cents FROM "+paymentJoin+" WHERE p.user_id=? AND "+paymentFilter+" ORDER BY p.source_updated_at DESC LIMIT 100").bind(userId)]);
 if(result.some(x=>!x.success))return {status:503,body:{error:"finance_read_failed"}};
 return {status:200,body:{ok:true,mode:"STAGING_READ_ONLY",wallet:result[0].results[0]??null,reseller_credit_history:result[1].results,credit_history:result[2].results,payments:result[3].results}};
}