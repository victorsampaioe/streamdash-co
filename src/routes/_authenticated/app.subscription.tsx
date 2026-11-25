import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { backendConfig } from "@/lib/backend/mode";
import { fetchNativeAccountSnapshot } from "@/lib/backend/native-account-snapshot";
import { CalendarDays, CheckCircle2, Clock, CreditCard, Zap, Package, Rocket, Coins, MessageCircle } from "lucide-react";
import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useSubscription, planLabel, statusLabel } from "@/hooks/use-subscription";
import { PLANS, CREDIT_PACKS, formatBRL, effectivePriceCents, isYearlyPromoActive, isMonthlyPromoActive, type PlanId } from "@/lib/payments";
import { createPixPayment } from "@/lib/mercadopago.functions";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PixDialog } from "@/components/payments/pix-dialog";
import { getParentResellerPlans } from "@/lib/reseller.functions";
import { getAnnualPromo } from "@/lib/annual-promo.functions";
import { ResellerCreditRules } from "@/components/subscription/reseller-credit-rules";
import { NewUserTelegramSupport } from "@/components/subscription/new-user-telegram-support";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/app/subscription")({
  head: () => ({
    meta: [
      { title: "Minha Assinatura — StreamMonitor" },
      { name: "description", content: "Gerencie sua assinatura e renove seu plano StreamMonitor com PIX." },
      { property: "og:title", content: "Minha Assinatura — StreamMonitor" },
      { property: "og:description", content: "Gerencie sua assinatura e renove seu plano StreamMonitor com PIX." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SubscriptionPage,
});

function SubscriptionPage() {
  if (backendConfig.mode === "cloudflare" && backendConfig.apiBase) return <NativeSubscriptionPage apiBase={backendConfig.apiBase}/>;
  return <LegacySubscriptionPage/>;
}

function NativeSubscriptionPage({apiBase}:{apiBase:string}) {
  const account=useQuery({queryKey:["native-account-snapshot",apiBase],queryFn:()=>fetchNativeAccountSnapshot(apiBase),staleTime:30_000,retry:1});
  const formatDate=(v:string|null)=>v?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(v)):"—";
  if(account.isPending)return <Card className="p-6" role="status">Consultando assinatura...</Card>;
  if(account.isError||!account.data)return <Card className="p-6 space-y-3"><p role="alert">Não foi possível consultar sua assinatura. Isso não significa que ela expirou.</p><Button variant="outline" onClick={()=>void account.refetch()}>Tentar novamente</Button></Card>;
  const data=account.data;
  return <div className="space-y-6"><h1 className="text-2xl font-bold">Minha assinatura</h1>
   <Card className="p-4 text-sm text-muted-foreground">Consulta de dados sincronizados na Cloudflare. Compra e renovação por Pix ainda não estão habilitadas neste ambiente.</Card>
   <Card className="p-5 space-y-3"><h2 className="font-semibold">Assinaturas registradas</h2>{data.subscriptions.length?data.subscriptions.map(s=><div key={s.subscription_id} className="flex flex-wrap justify-between gap-2 border-b pb-2"><span>{planLabel(s.plan)} · {s.status}</span><span>Vencimento: {formatDate(s.expires_at)}</span></div>):<p>Nenhum registro de assinatura.</p>}{data.wallet_credits!==null&&<p>Saldo registrado da revenda: {data.wallet_credits} créditos</p>}</Card>
   <Card className="p-5 space-y-3"><h2 className="font-semibold">Pagamentos recentes</h2>{data.payments.length?data.payments.map(p=><div key={p.payment_id} className="flex flex-wrap justify-between gap-2 border-b pb-2"><span>{formatBRL(p.amount_cents)} · {p.status}</span><span>{formatDate(p.paid_at)}</span></div>):<p>Nenhum registro de pagamento.</p>}</Card>
  </div>;
}

function LegacySubscriptionPage() {
  const { data, isLoading, refetch } = useSubscription();
  const navigate = useNavigate();

  // Resellers are allowed to see this page to buy more credits, but it will be filtered below
  const isReseller = data?.profile?.is_reseller === true
    || data?.profile?.role === "reseller"
    || data?.profile?.role === "sub_reseller";
  const [openPlan, setOpenPlan] = useState<PlanId | null>(null);
  const [pix, setPix] = useState<any>(null);
  const getParentPlans = useServerFn(getParentResellerPlans);
  const readAnnualPromo = useServerFn(getAnnualPromo);
  const { data: annualPromo } = useQuery({
    queryKey: ["annual-promo-20261119"],
    queryFn: () => readAnnualPromo(),
    enabled: !!data,
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
  const { data: parentPlans } = useQuery({ 
    queryKey: ["parent-plans", data?.parentId || data?.ownerId || "admin"], 
    queryFn: () => getParentPlans(),
    enabled: !!data
  });

  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const createPix = useServerFn(createPixPayment);

  const sub = data?.subscription;
  const parentPlansData = parentPlans?.plans || [];
  const parentProfileData = parentPlans?.parent || null;
  // Clients/resellers directly under the Admin account use the platform plans + Admin PIX
  const parentIsAdmin = !!(parentPlans as any)?.parentIsAdmin;
  const useAdminPix = !data?.parentId || parentIsAdmin;

  const clientPlans = parentPlansData.filter((p) => (p.kind ?? "plan") === "plan");
  const creditPlans = parentPlansData.filter((p) => p.kind === "credits");

  const parentName = parentProfileData?.full_name || "Seu Revendedor";


  const openParentWhatsapp = useCallback((message: string) => {
    const phone = (parentProfileData?.whatsapp || parentProfileData?.phone || "").replace(/\D/g, "");
    if (!phone) {
      toast.error("Seu revendedor ainda não cadastrou um WhatsApp de contato.");
      return;
    }
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank");
  }, [parentProfileData]);


  const handlePaid = useCallback(async () => {
    await refetch();
    window.dispatchEvent(new Event("streammonitor:payment-confirmed"));
    toast.success("Pagamento confirmado! Saldo atualizado e recursos liberados.");
    setOpenPlan(null);
    setPix(null);
    navigate({ to: "/app" });
  }, [refetch, navigate]);

  async function handleRenew(plan: PlanId) {
    setOpenPlan(plan);
    setLoading(true);
    setPix(null);
    setPaymentError(null);
    try {
      const res = await createPix({ data: { plan } });
      if (res.creditOnly) {
        await refetch();
        toast.success("Sua assinatura foi renovada usando os créditos de indicação!");
        setOpenPlan(null);
        setPix(null);
        return;
      }
      setPix(res);
      if (res.referralDiscountCents > 0) {
        toast.success(`Crédito de indicação aplicado: ${formatBRL(res.referralDiscountCents)}!`);
      }
      if (!res.integrationReady) {
        toast.info("Estrutura de pagamento pronta. Configure o Mercado Pago para gerar o QR Code PIX.");
      }
      refetch();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Falha ao iniciar pagamento";
      setPaymentError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="sm-page sm-page-subscription space-y-6 w-full max-w-6xl">
      <div data-section="Planos & Créditos" className="sm-section-hero">
        <h1 className="text-2xl font-bold">Minha Assinatura</h1>
        <p className="text-sm text-muted-foreground mt-1">Gerencie seu plano e renovações.</p>
        <a href="/app/indique" className="mt-3 inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-4 py-2 text-xs font-semibold text-blue-500 hover:bg-blue-500/20">
          🎁 Indique amigos, ganhe 30% de crédito recorrente na fatura
        </a>
      </div>

      {!isLoading && useAdminPix && !isReseller && (
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Como começar no Stream Monitor">
          <Card className="flex flex-col justify-between rounded-2xl border-blue-500/40 bg-gradient-to-br from-blue-500/15 to-transparent p-5 sm:p-6">
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-400">Quero monitorar meus servidores</div>
              <h2 className="text-xl font-extrabold">Plano mensal</h2>
              <p className="mt-2 text-3xl font-black">{formatBRL(2500)} <span className="text-sm font-normal text-muted-foreground">/ 30 dias</span></p>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">DNS, HTTP, SSL, histórico de incidentes, alertas pelo Telegram e acesso às ferramentas disponíveis no plano.</p>
            </div>
            <Button className="mt-5 w-full" onClick={()=>handleRenew("monthly")} disabled={loading}>
              <CreditCard className="mr-2 h-4 w-4"/> Ativar meu monitoramento por Pix
            </Button>
          </Card>
          <Card className="flex flex-col justify-between rounded-2xl border-indigo-500/40 bg-gradient-to-br from-indigo-500/15 to-transparent p-5 sm:p-6">
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-indigo-400">Quero trabalhar com revenda</div>
              <h2 className="text-xl font-extrabold">Começar com 10 créditos</h2>
              <p className="mt-2 text-3xl font-black">{formatBRL(6000)} <span className="text-sm font-normal text-muted-foreground">/ pacote</span></p>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">O Pix de créditos converte sua conta em revenda após a confirmação. Cada crédito equivale a um mês de acesso para um cliente.</p>
              <p className="mt-2 text-xs text-indigo-200">O painel permanece operacional com créditos no saldo — inclusive por quatro meses ou mais, sem mensalidade extra do painel.</p>
            </div>
            <Button className="mt-5 w-full bg-indigo-600 hover:bg-indigo-500" onClick={()=>handleRenew("credits_10")} disabled={loading}>
              <Coins className="mr-2 h-4 w-4"/> Comprar 10 créditos por Pix
            </Button>
          </Card>
        </section>
      )}
      {!isLoading && annualPromo && (
        <Card className="relative overflow-hidden rounded-2xl border-2 border-amber-400/70 bg-gradient-to-br from-amber-400/20 via-orange-500/10 to-transparent p-5 sm:p-7">
          <div className="absolute right-5 top-4 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-black">🔥 SÓ HOJE</div>
          <div className="max-w-xl space-y-3">
            <p className="text-sm font-semibold text-amber-500">Oferta especial Stream Monitor para todos os clientes e revendedores</p>
            <h2 className="text-2xl sm:text-3xl font-black">Plano anual por {formatBRL(annualPromo.priceCents)}</h2>
            <p className="text-sm text-muted-foreground">12 meses de acesso com pagamento via Pix e ativação automática após confirmação. Promoção válida até 23h59 de hoje (horário de Brasília), inclusive para assinaturas vencidas.</p>
            <Button size="lg" className="w-full sm:w-auto" onClick={() => handleRenew("yearly")} disabled={loading}>Aproveitar plano anual por {formatBRL(annualPromo.priceCents)}</Button>
          </div>
        </Card>
      )}
      {!isLoading && <ResellerCreditRules compact={false}/>}
      <NewUserTelegramSupport/>
      {isLoading ? (
        <Card className="p-6"><p className="text-sm text-muted-foreground">Carregando...</p></Card>
      ) : (
        <Card className="p-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                {isReseller ? (
                  <Rocket className="h-5 w-5 text-purple-500" />
                ) : (
                  <Zap className="h-5 w-5 text-primary" />
                )}
                <h2 className="text-lg font-semibold">
                  {isReseller ? "Conta de Revendedor" : sub ? `Plano ${planLabel(sub.plan)}` : "Plano —"}
                </h2>
                {isReseller ? (
                  <Badge className="bg-purple-500 hover:bg-purple-600">Revendedor Ativo</Badge>
                ) : sub && (
                  <Badge variant={data?.isExpired ? "destructive" : data?.isExpiringSoon ? "outline" : "default"}>
                    {statusLabel(sub.status)}
                  </Badge>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                {isReseller ? (
                  <>
                    <Metric icon={Coins} label="Créditos disponíveis" value={`${data?.profile?.credits ?? 0} crédito(s)`} highlight={(data?.profile?.credits ?? 0) === 0} danger={(data?.profile?.credits ?? 0) < 0} />
                    <Metric icon={CheckCircle2} label="Tipo de conta" value="Revendedor" />
                    <Metric icon={Clock} label="Status operacional" value={(data?.profile?.credits ?? 0) > 0 ? "Ativo" : "Pausado (Sem créditos)"} danger={(data?.profile?.credits ?? 0) === 0} />
                  </>
                ) : (
                  <>
                    <Metric icon={Clock} label="Dias restantes" value={sub ? `${data?.daysRemaining ?? 0} dia(s)` : "—"} highlight={data?.isExpiringSoon} danger={data?.isExpired} />
                    <Metric icon={CalendarDays} label="Vencimento" value={sub ? new Date(sub.expires_at).toLocaleDateString("pt-BR") : "—"} />
                    <Metric icon={CheckCircle2} label="Cadastrado em" value={sub ? new Date(sub.started_at).toLocaleDateString("pt-BR") : "—"} />
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {!isLoading && (
        <div>
          <h2 className="text-lg font-semibold mb-3">
            {data?.isExpired ? "Renovar Assinatura" : "Planos de Cliente"}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {useAdminPix ? PLANS.map((plan) => {
            const isPromo = plan.id === "monthly" ? isMonthlyPromoActive() : plan.id === "yearly" ? !!annualPromo : false;
            const promoLabel = plan.id === "monthly" ? "🔥 Só hoje" : "🔥 Só hoje";
            const price = plan.id === "yearly" && annualPromo ? annualPromo.priceCents : effectivePriceCents(plan);
            return (
            <Card key={plan.id} className={cn("p-6 relative", plan.highlight && !isPromo && "border-primary/60 ring-1 ring-primary/30", isPromo && "border-warning/60 ring-1 ring-warning/30")}>
              {isPromo ? (
                <Badge className="absolute -top-2 right-4 bg-warning text-warning-foreground">{promoLabel}</Badge>
              ) : plan.highlight ? (
                <Badge className="absolute -top-2 right-4">Mais popular</Badge>
              ) : null}
              <div className="space-y-3">
                <h3 className="font-semibold">{plan.name}</h3>
                <div className="text-3xl font-bold">
                  {isPromo && <span className="text-base font-normal text-muted-foreground line-through mr-2">{formatBRL(plan.priceCents)}</span>}
                  {formatBRL(price)}
                  <span className="text-sm text-muted-foreground font-normal"> /{plan.id === "monthly" ? "mês" : "ano"}</span>
                </div>
                {isPromo && (
                  <p className="text-xs text-warning font-medium">Promoção válida só hoje — amanhã volta para {formatBRL(plan.priceCents)}.</p>
                )}
                <ul className="space-y-1.5 text-sm text-muted-foreground">
                  {plan.perks.map((p) => (
                    <li key={p} className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-success" />{p}</li>
                  ))}
                </ul>
                <Button className="w-full" onClick={() => handleRenew(plan.id)}>
                  <CreditCard className="h-4 w-4 mr-2" />
                  {data?.isExpired ? "Renovar" : "Assinar"} com PIX
                </Button>
              </div>
            </Card>
            );
          }) : data?.parentId ? (
            <div className="md:col-span-2 p-12 text-center border border-dashed rounded-xl">
               <Package className="h-12 w-12 mx-auto text-muted-foreground/30 mb-4" />
                <h3 className="text-lg font-semibold">Planos de {parentName}</h3>
                <p className="text-muted-foreground text-sm mb-6">
                  {clientPlans.length === 0
                    ? "Você faz parte de uma rede privada, mas seu revendedor ainda não configurou planos. Fale com ele pelo WhatsApp para contratar ou renovar."
                    : "Escolha um dos planos abaixo configurados pelo seu revendedor. A negociação é feita diretamente com ele pelo WhatsApp."}
                </p>
                {clientPlans.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                    {clientPlans.map((plan: any) => (
                      <Card key={plan.id} className="p-6 relative border-2 border-muted hover:border-primary/30 transition-all">
                        <div className="space-y-3">
                          <h3 className="font-semibold">{plan.name}</h3>
                          <div className="text-3xl font-bold">
                            {formatBRL(plan.price_cents)}
                            <span className="text-sm text-muted-foreground font-normal"> / {plan.duration_days} dias</span>
                          </div>
                          <Button 
                            className="w-full" 
                            variant="outline" 
                            onClick={() => openParentWhatsapp(`Olá, gostaria de contratar/renovar o plano "${plan.name}" (${plan.duration_days} dias) no valor de ${formatBRL(plan.price_cents)}.`)}
                          >
                            <MessageCircle className="h-4 w-4 mr-2" />
                            Contratar via WhatsApp
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <Button onClick={() => openParentWhatsapp("Olá, gostaria de contratar/renovar meu acesso ao StreamMonitor.")}>
                    <MessageCircle className="h-4 w-4 mr-2" />
                    Falar com meu revendedor
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Reseller inside a tree: buys credits from the parent reseller via WhatsApp (never Admin PIX) */}
      {!isLoading && data?.parentId && !parentIsAdmin && (
        <div className="pt-4">
          <div className="flex items-center gap-2 mb-4">
            <Rocket className="h-5 w-5 text-purple-500" />
            <h2 className="text-lg font-semibold">Comprar créditos com {parentName}</h2>
          </div>
          {creditPlans.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {creditPlans.map((pack: any) => (
                <Card key={pack.id} className="p-6 border-2 border-muted hover:border-purple-300 transition-colors">
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-bold text-xl">{pack.name}</h3>
                      <div className="text-3xl font-extrabold mt-1">{formatBRL(pack.price_cents)}</div>
                      <p className="text-xs text-muted-foreground mt-1">{pack.credits_amount ?? 0} crédito(s)</p>
                    </div>
                    <Button
                      className="w-full gap-2"
                      onClick={() => openParentWhatsapp(`Olá, gostaria de comprar o pacote "${pack.name}" (${pack.credits_amount ?? 0} créditos) no valor de ${formatBRL(pack.price_cents)}.`)}
                    >
                      <MessageCircle className="h-4 w-4" />
                      Comprar via WhatsApp
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-8 text-center border-dashed">
              <p className="text-sm text-muted-foreground mb-4">
                Seu revendedor ainda não configurou pacotes de créditos. Fale com ele pelo WhatsApp para recarregar seu saldo.
              </p>
              <Button onClick={() => openParentWhatsapp("Olá, gostaria de comprar créditos para minha revenda.")}>
                <MessageCircle className="h-4 w-4 mr-2" />
                Falar com meu revendedor
              </Button>
            </Card>
          )}
        </div>
      )}


      {/* Credit Packs (Admin PIX) — exclusive to resellers with no parent reseller */}
      {!isLoading && useAdminPix && (
        <div className="pt-4">
          <div className="flex items-center gap-2 mb-4">
            <Rocket className="h-5 w-5 text-purple-500" />
            <h2 className="text-lg font-semibold">🚀 Comprar mais créditos</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {CREDIT_PACKS.filter(pack=>[10,30,50].includes(pack.credits??0)).map((pack) => (
              <Card key={pack.id} className={cn("p-6 relative border-2", pack.highlight ? "border-purple-500 ring-1 ring-purple-200" : "border-muted hover:border-purple-300 transition-colors")}>
                {pack.highlight && (
                  <Badge className="absolute -top-2 right-4 bg-purple-500">Melhor oferta</Badge>
                )}
                <div className="space-y-4">
                  <div>
                    <h3 className="font-bold text-xl">{pack.name}</h3>
                    <div className="text-3xl font-extrabold mt-1">
                      {formatBRL(pack.priceCents)}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Pagamento único via PIX</p>
                  </div>
                  
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    {pack.perks.map((p) => (
                      <li key={p} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-purple-500" />
                        {p}
                      </li>
                    ))}
                  </ul>

                  <Button 
                    className={cn("w-full gap-2", pack.highlight ? "bg-purple-600 hover:bg-purple-700" : "")} 
                    onClick={() => handleRenew(pack.id)}
                    disabled={loading}
                  >
                    <CreditCard className="h-4 w-4" />
                    Comprar com PIX
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}


      <PixDialog
        openPlan={openPlan}
        onClose={() => { setOpenPlan(null); setPix(null); setPaymentError(null); }}
        pix={pix}
        loading={loading}
        error={paymentError}
        onPaid={handlePaid}
      />
    </div>
  );
}

function Metric({ icon: Icon, label, value, highlight, danger }: { icon: any; label: string; value: string; highlight?: boolean; danger?: boolean }) {
  return (
    <div className={cn("rounded-md border p-3", danger && "border-destructive/50 bg-destructive/5", highlight && "border-warning/50 bg-warning/5")}>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</div>
      <div className="mt-1 text-base font-semibold">{value}</div>
    </div>
  );
}
