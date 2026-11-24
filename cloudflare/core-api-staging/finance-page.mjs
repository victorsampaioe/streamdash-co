// Native Cloudflare staging finance views. Read-only and rendered only after verified session.
const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const integer=v=>Number.isSafeInteger(v)?new Intl.NumberFormat("pt-BR").format(v):"—";
const money=v=>Number.isSafeInteger(v)?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100):"—";
const date=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(v)):"—";
const table=(headers,rows)=>'<div class="table"><table><thead><tr>'+headers.map(h=>"<th>"+esc(h)+"</th>").join("")+"</tr></thead><tbody>"+(rows.length?rows.map(r=>"<tr>"+r.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join(""):'<tr><td colspan="'+headers.length+'">Nenhum registro</td></tr>')+"</tbody></table></div>";
const card=(label,value)=>'<article><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></article>';
export function financePage(path,result){
 const admin=path==="/dashboard/admin";
 const heading=admin?"Resumo administrativo":"Minha carteira e pagamentos";
 let body="";
 if(result?.status!==200){
  const denied=result?.status===403;
  body='<section><h2>'+(denied?'Acesso restrito':'Dados indisponíveis')+'</h2><p>'+(denied?'Esta área exige permissão administrativa vigente.':'A sincronização financeira não está atualizada ou consistente. Nenhum saldo será exibido até a validação.')+'</p></section>';
 }else if(admin){
  const s=result.body.stats||{};
  body='<section class="cards">'+card("Usuários",integer(s.total_users))+card("Assinantes ativos",integer(s.active_subscribers))+card("Revendedores pagantes ativos",integer(s.active_paid_resellers))+card("Pagantes ativos únicos",integer(s.unique_active_paying))+card("Pagamentos aprovados",integer(s.approved_payments))+card("Receita aprovada",money(s.approved_revenue_cents))+'</section>';
 }else{
  const b=result.body,rows=b.payments||[];
  body='<section class="cards">'+card("Créditos da carteira",b.wallet?integer(b.wallet.credits):"Não possui")+card("Última atualização da carteira",date(b.wallet?.updated_at))+'</section>';
  const history=(title,items)=>'<section><h2>'+esc(title)+'</h2>'+table(["Tipo","Quantidade","Data"],(items||[]).map(h=>[h.type,integer(h.amount),date(h.created_at)]))+"</section>";
  body+=history("Extrato de revenda",b.reseller_credit_history)+history("Histórico de créditos",b.credit_history);
  body+='<section><h2>Pagamentos recentes</h2>'+table(["Plano","Situação","Valor","Data"],rows.map(p=>[p.plan,p.status,p.currency&&p.currency!=="BRL"?String(p.amount_cents)+" centavos "+p.currency:money(p.amount_cents),date(p.paid_at)]))+"</section>";
 }
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stream Monitor | '+esc(heading)+'</title><style>body{margin:0;background:#0d1728;color:#e8f1ff;font:15px system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:24px}a{color:#8ad4ff}nav{display:flex;gap:18px;flex-wrap:wrap;margin-bottom:28px}h1{font-size:26px}h2{font-size:18px}section{background:#14243d;border:1px solid #284260;border-radius:12px;padding:18px;margin:16px 0}section.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px}article{padding:12px;background:#0d1728;border-radius:10px}strong{display:block;font-size:22px;color:#8ad4ff;margin-top:7px}small,p{color:#b6c9e0}.table{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:12px 8px;border-bottom:1px solid #284260;white-space:nowrap}</style></head><body><main><nav><a href="/dashboard">Painel</a><a href="/dashboard/finance">Minha carteira</a></nav><h1>'+esc(heading)+'</h1><p>Stream Monitor · Piloto Cloudflare · Somente leitura. Dados espelhados; não autoriza pagamentos, renovações ou alterações de saldo.</p>'+body+'</main></body></html>';
}
