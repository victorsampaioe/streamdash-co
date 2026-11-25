// Read-only account view. The caller MUST pass a verified server-side session, never a request user ID.
const clean=(value)=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export async function readAccount(db,session,now=Date.now()){
 const id=session?.userId;
 if(!id)return null;
 const queries=[
  db.prepare("SELECT u.user_id,u.username,u.display_name,u.credits,u.imported_at FROM migration_users_stage u JOIN migration_auth_accounts_stage a ON a.user_id=u.user_id AND lower(a.email)=lower(u.email) JOIN migration_auth_pilot_allowlist l ON l.user_id=u.user_id WHERE u.user_id=? AND a.disabled=0 AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='profiles' AND t.source_id=u.user_id)").bind(id),
  db.prepare("SELECT r.role FROM migration_roles_stage r WHERE r.user_id=? AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='roles' AND t.source_id=r.user_id||':'||r.role) ORDER BY r.role").bind(id),
  db.prepare("SELECT credits FROM migration_reseller_wallet_stage w WHERE reseller_id=? AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='reseller_wallet' AND t.source_id=w.wallet_id)").bind(id),
  db.prepare("SELECT subscription_id,plan,status,started_at,expires_at,cancelled_at FROM migration_subscriptions_stage s WHERE user_id=? AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='subscriptions' AND t.source_id=s.subscription_id) ORDER BY expires_at DESC LIMIT 50").bind(id),
  db.prepare("SELECT payment_id,status,amount_cents,paid_at FROM migration_payments_stage p WHERE user_id=? AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='payments' AND t.source_id=p.payment_id) ORDER BY source_updated_at DESC LIMIT 25").bind(id)
 ];
 const results=await db.batch(queries);
 if(results.length!==5||results.some(r=>r.success!==true))throw Error("snapshot_unavailable");
 const [profiles,roles,wallets,subs,payments]=results.map(r=>r.results??[]);
 if(profiles.length!==1||wallets.length>1)return null;
 const active=subs.filter(s=>s.status==="active"&&s.cancelled_at==null&&Number.isFinite(Date.parse(s.started_at))&&Date.parse(s.started_at)<=now&&Number.isFinite(Date.parse(s.expires_at))&&Date.parse(s.expires_at)>now);
 return {mode:"STAGING_READ_ONLY",profile:profiles[0],roles_snapshot:roles.map(r=>r.role),wallet_credits:wallets[0]?.credits??null,active_subscriptions_snapshot:active,subscriptions:subs,payments};
}
export function accountPage(a){
 const money=(n)=>Number.isSafeInteger(n)?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100):"—";
 const date=(v)=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(v)):"—";
 const servers=Array.isArray(a.servers)?a.servers:[];
 const serverRows=servers.map(s=>"<tr><td>"+clean(s.name||"Servidor")+"</td><td>"+clean(s.host||"—")+"</td><td>"+clean(s.monitoring_paused?"Pausado":s.current_status||"Não verificado")+"</td><td>"+clean(s.dns_status||"—")+"</td></tr>").join("");
 const serverSection='<section><h2>Meus servidores</h2><p>Dados espelhados, não representam uma verificação em tempo real. Última sincronização: '+clean(a.serverSync?.last_checked_at||"indisponível")+' UTC. Até 100 registros.</p><div style="overflow-x:auto"><table><thead><tr><th>Servidor</th><th>DNS</th><th>Estado</th><th>DNS status</th></tr></thead><tbody>'+(serverRows||'<tr><td colspan="4">Nenhum servidor</td></tr>')+'</tbody></table></div></section>';
 const subRows=a.subscriptions.map(s=>"<tr><td>"+clean(s.plan)+"</td><td>"+clean(s.status)+"</td><td>"+clean(date(s.expires_at))+"</td></tr>").join("");
 const payRows=a.payments.map(p=>"<tr><td>"+clean(p. --- TRUNCATED --- 5,993 chars