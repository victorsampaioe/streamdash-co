// Read-only account view. The caller MUST pass a verified server-side session, never a request user ID.
const clean=(value)=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export async function readAccount(db,session,now=Date.now()){
 const id=session?.userId;
 if(!id)return null;
 const queries=[
  db.prepare("SELECT u.user_id,u.username,u.display_name,u.credits,u.imported_at FROM migration_users_stage u JOIN migration_auth_accounts_stage a ON a.user_id=u.user_id AND lower(a.email)=lower(u.email) JOIN migration_auth_pilot_allowlist l ON l.user_id=u.user_id WHERE u.user_id=? AND a.disabled=0 AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='profiles' AND t.source_id=u.user_id)").bind(id),
  db.prepare("SELECT role FROM migration_roles_stage WHERE user_id=? ORDER BY role").bind(id),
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
 const subRows=a.subscriptions.map(s=>"<tr><td>"+clean(s.plan)+"</td><td>"+clean(s.status)+"</td><td>"+clean(date(s.expires_at))+"</td></tr>").join("");
 const payRows=a.payments.map(p=>"<tr><td>"+clean(p.status)+"</td><td>"+clean(money(p.amount_cents))+"</td><td>"+clean(date(p.paid_at))+"</td></tr>").join("");
 return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stream Monitor | Piloto Cloudflare</title><style>body{margin:0;background:#0d1728;color:#e8f1ff;font:16px system-ui,sans-serif}main{max-width:780px;margin:auto;padding:24px}section{background:#14243d;border:1px solid #284260;border-radius:12px;padding:18px;margin:16px 0}h1,h2{margin-top:0}small,p{color:#b6c9e0}a,button{color:#e8f1ff}button{background:#234f91;border:0;padding:12px;border-radius:8px}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:9px 4px;border-bottom:1px solid #284260}strong{color:#8ad4ff}</style><main><h1>Stream Monitor</h1><p>Ambiente de teste Cloudflare · Somente leitura. Os dados espelhados não autorizam compras ou alterações.</p><section><h2>Minha conta</h2><p>Usuário: '+clean(a.profile.display_name||a.profile.username||"Conta verificada")+'</p><p>Permissões espelhadas: '+clean(a.roles_snapshot.join(", ")||"Nenhuma")+'</p><p>Créditos do perfil: <strong>'+clean(a.profile.credits??0)+'</strong></p><p>Créditos da carteira: <strong>'+clean(a.wallet_credits??"Não possui")+'</strong></p><p>Assinaturas vigentes no espelho: <strong>'+a.active_subscriptions_snapshot.length+'</strong></p></section><section><h2>Assinaturas</h2><table><thead><tr><th>Plano</th><th>Status</th><th>Vencimento</th></tr></thead><tbody>'+ (subRows||'<tr><td colspan="3">Nenhuma assinatura</td></tr>')+'</tbody></table></section><section><h2>Pagamentos recentes</h2><table><thead><tr><th>Status</th><th>Valor</th><th>Data</th></tr></thead><tbody>'+(payRows||'<tr><td colspan="3">Nenhum pagamento</td></tr>')+'</tbody></table></section><p><a href="/v1/account">Dados da minha conta (JSON)</a></p><form method="POST" action="/auth/logout"><button type="submit">Sair da sessão de teste</button></form></main></html>';
}
