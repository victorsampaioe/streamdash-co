import {useServerFn} from "@tanstack/react-start";
import {useQuery} from "@tanstack/react-query";
import {Gift,Copy,Share2} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {getMonthReferralDashboard} from "@/lib/referral-program.functions";
export function MonthReferralPage(){
  const load=useServerFn(getMonthReferralDashboard);
  const q=useQuery({queryKey:["month-referral-campaign"],queryFn:()=>load(),staleTime:15000,refetchInterval:30000});
  const data=q.data,link=data?.available?"https://streammonitor.site/auth?ref="+encodeURIComponent(data.code):"";
  return <div className="space-y-5 max-w-6xl">
    <section className="rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 p-6 sm:p-9 text-white">
      <div className="flex items-center gap-2 text-sm font-bold text-emerald-300"><Gift size={20}/> PROGRAMA DE INDICAÇÃO</div>
      <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Indique e ganhe <span className="text-emerald-300">1 mês grátis!</span></h1>
      <p className="mt-3 max-w-xl text-sm text-slate-300">Seu amigo cria uma conta nova com seu convite, conhece a demonstração e paga a assinatura. Você ganha 30 dias de acesso a cada indicação com pagamento confirmado.</p>
    </section>
    {q.isPending?<p className="text-sm text-muted-foreground">Consultando suas indicações…</p>:q.isError||!data?.available?<Card className="p-5"><p className="font-bold">Campanha em preparação</p><p className="text-sm text-muted-foreground">O código será exibido somente quando o sistema de recompensas estiver disponível.</p><Button className="mt-3" variant="outline" onClick={()=>void q.refetch()}>Atualizar</Button></Card>:<>
      <Card className="space-y-3 p-5"><h2 className="font-bold">Seu código exclusivo</h2><div className="text-2xl font-black text-emerald-500">{data.code}</div><input readOnly aria-label="Link para ganhar um mês grátis" value={link} className="w-full rounded-xl border bg-muted/30 p-3 text-sm" onFocus={e=>e.currentTarget.select()}/><div className="flex flex-wrap gap-2"><Button onClick={()=>void navigator.clipboard.writeText(link).then(()=>toast.success("Link copiado")).catch(()=>toast.error("Copie o link manualmente."))}><Copy size={16}/> Copiar link</Button><Button variant="outline" onClick={()=>window.open("https://wa.me/?text="+encodeURIComponent("Conheça o Stream Monitor com meu convite! Assinatura mensal por R$ 15,00. "+link),"_blank","noopener,noreferrer")}><Share2 size={16}/> Compartilhar</Button></div></Card>
      <div className="grid gap-3 sm:grid-cols-3">{[{label:"Cadastros indicados",value:data.total},{label:"Meses grátis confirmados",value:data.rewarded},{label:"Estornos em revisão",value:data.reviews}].map(m=><Card className="p-5" key={m.label}><p className="text-xs text-muted-foreground">{m.label}</p><p className="mt-2 text-3xl font-black">{m.value}</p></Card>)}</div>
      <Card className="space-y-3 p-5"><h2 className="font-bold">Histórico das indicações</h2>{!data.rows.length&&<p className="text-sm text-muted-foreground">Nenhuma indicação ainda.</p>}{data.rows.map((r,i)=><div key={i} className="flex flex-wrap items-center justify-between gap-2 border-b py-3"><div><p className="font-medium">Indicação #{data.total-i}</p><p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString("pt-BR")}</p></div><Badge variant={r.rewarded_at&&!r.refunded_at?"default":"secondary"}>{r.refunded_at?"Estorno em revisão":r.rewarded_at?"+30 dias concedidos":"Aguardando pagamento"}</Badge></div>)}</Card>
    </>}
    <Card className="p-5 space-y-2"><h2 className="font-bold">Regras da campanha</h2><p className="text-sm text-muted-foreground">Apenas novos cadastros pelo código MES-. Sem teste operacional gratuito: o indicado acessa a demonstração e o plano mensal custa R$ 15,00. Pela regra atual da campanha, a primeira assinatura paga de pelo menos R$ 25,00 gera 30 dias ao indicador; o novo plano mensal de R$ 15,00 não atinge esse mínimo. Cada conta gera apenas uma recompensa; renovações não geram novos meses. Não acumula com o programa de 30% para a mesma indicação. Pagamentos estornados ficam em revisão.</p></Card>
  </div>;
}
