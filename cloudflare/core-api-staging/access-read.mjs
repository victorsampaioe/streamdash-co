// Native, read-only entitlement projection for the isolated Cloudflare pilot.
// Not an authorization decision for mutations. Session identity is supplied by the worker.
const modules=["auto_shadow_profiles","auto_shadow_auth_users","auto_shadow_roles","auto_shadow_subscriptions","auto_shadow_reseller_wallet"];
const keys=["profiles","auth_users","roles","subscriptions"];
function time(v){return typeof v==="string"?Date.parse(v.includes("T")?v:v.replace(" ","T")+"Z"):NaN;}
export function projectAccess({roles,credits,subscriptions},now=Date.now()){
 if(!Array.isArray(roles)||!Array.isArray(subscriptions)||!Number.isSafeInteger(credits)||credits<0)return {state:"unknown"};
 if(roles.includes("admin"))return {state:"admin"};
 if(credits>0)return {state:"reseller_credits"};
 if(subscriptions.length>1)return {state:"unknown"};
 if(!subscriptions.length)return {state:"inactive"};
 const s=subscriptions[0],exp=time(s.expires_at),start=time(s.started_at);
 if(!Number.isFinite(exp)||!Number.isFinite(start)||exp<start)return {state:"unknown"};
 if(exp<=now||["expired","cancelled"].includes(s.status))return {state:"inactive"};
 if(s.status==="active"&&s.plan!=="trial")return {state:"subscription_active",expires_at:s.expires_at};
 if(s.status==="trial"&&s.plan==="trial"&&exp-start>=36*3600000)return {state:"referral_verification_required"};
 if(s.status==="trial"&&s.plan==="trial")return {state:"inactive"};
 return {state:"unknown"};
}
export function projectPremiumAccess({roles,credits,subscriptions},now=Date.now()){
 if(!Array.isArray(roles)||!Array.isArray(subscriptions)||!Number.isSafeInteger(credits)||credits<0)return {state:"unknown"};
 if(roles.includes("admin"))return {state:"admin"};
 if(subscriptions.length>1)return {state:"unknown"};
 const sub=subscriptions[0];
 if(sub&&sub.status==="active"&&["monthly","yearly","basic","reseller"].includes(sub.plan)&&time(sub.expires_at)>now)return {state:"subscription_active"};
 if(credits>0&&roles.some(r=>["reseller","sub_reseller"].includes(r)))return {state:"reseller_credits"};
 return {state:"inactive"};
}
export async function handleAccessRead(db,userId,now=Date.now(),policy="default"){
 const audit=await db.prepare("SELECT module,status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module IN ("+modules.map(()=>"?").join(",")+")").bind(...modules).all();
 const fresh=audit.success&&audit.results.length===modules.length&&audit.results.every(r=>{const age=now-time(r.last_checked_at);return r.status==="metadata_synced"&&Number.isSafeInteger(r.source_count)&&r.source_count===r.edge_count&&age>=-60000&&age<30*60000});
 if(!fresh)return {status:503,body:{error:"access_snapshot_stale"}};
 const drift=await db.prepare("SELECT received_at_ms,drift_json FROM migration_readonly_source_counts ORDER BY received_at_ms DESC LIMIT 1").first();
 let counts;try{counts=JSON.parse(drift?.drift_json||"null")}catch{}
 if(!drift||!Number.isSafeInteger(drift.received_at_ms)||now-drift.received_at_ms< -60000||now-drift.received_at_ms>=30*60000||!counts||keys.some(k=>counts[k]!==0))return {status:503,body:{error:"access_snapshot_inconsistent"}};
 const tomb=(table,expr)=>"NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='"+table+"' AND t.source_id="+expr+")";
 const rows=await db.batch([
  db.prepare("SELECT u.user_id FROM migration_users_stage u JOIN migration_auth_accounts_stage a ON a.user_id=u.user_id WHERE u.user_id=? AND a.disabled=0 AND a.email_confirmed=1 AND "+tomb("profiles","u.user_id")+" AND "+tomb("auth_users","u.user_id")).bind(userId),
  db.prepare("SELECT r.role FROM migration_roles_stage r WHERE r.user_id=? AND "+tomb("roles","r.user_id||':'||r.role")).bind(userId),
  db.prepare("SELECT w.credits FROM migration_reseller_wallet_stage w WHERE w.reseller_id=? AND "+tomb("reseller_wallet","w.wallet_id")).bind(userId),
  db.prepare("SELECT s.plan,s.status,s.started_at,s.expires_at FROM migration_subscriptions_stage s WHERE s.user_id=? AND "+tomb("subscriptions","s.subscription_id")+" LIMIT 2").bind(userId)
 ]);
 if(rows.length!==4||rows.some(r=>r.success!==true))return {status:503,body:{error:"access_read_failed"}};
 if(rows[0].results.length!==1)return {status:403,body:{error:"account_unavailable"}};
 if(rows[2].results.length>1)return {status:503,body:{error:"access_snapshot_inconsistent"}};
 const project=policy==="premium"?projectPremiumAccess:projectAccess;
 const result=project({roles:rows[1].results.map(r=>r.role),credits:rows[2].results[0]?.credits??0,subscriptions:rows[3].results},now);
 return {status:200,body:{ok:true,mode:"STAGING_READ_ONLY",authoritative:false,...result}};
}
