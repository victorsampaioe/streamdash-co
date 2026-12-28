// Plan catalog — used by the subscription page and the (future) Mercado Pago PIX flow.
// Prices are stored in cents to avoid floating-point issues.

export type PlanId = "monthly" | "quarterly" | "yearly" | "credits_10" | "credits_30" | "credits_40" | string;

export type PlanDefinition = {
  id: PlanId;
  name: string;
  priceCents: number;
  durationDays?: number;
  credits?: number;
  highlight?: boolean;
  perks: string[];
};

export const MONTHLY_PRICE_CENTS = 1500;

export const PLANS: PlanDefinition[] = [
  {
    id: "monthly",
    name: "Mensal",
    priceCents: MONTHLY_PRICE_CENTS,
    durationDays: 30,
    perks: ["Central de ativação de aplicativos", "Vitrines de banners e artes", "Suporte por e-mail"],
  },
  {
    id: "quarterly",
    name: "Trimestral",
    priceCents: 6500,
    durationDays: 92,
    perks: ["Tudo do Mensal", "Pagamento por 92 dias", "Suporte por e-mail"],
  },
  {
    id: "yearly",
    name: "Anual",
    priceCents: 22000,
    durationDays: 365,
    perks: ["Tudo do Mensal", "Pagamento por 365 dias", "Suporte prioritário"],
  },
];

export const CREDIT_PACKS: PlanDefinition[] = [
  {
    id: "credits_10",
    name: "10 créditos",
    priceCents: 6000,
    credits: 10,
    perks: ["Painel de Revendedor ativado", "Créditos vitalícios", "Suporte VIP"],
  },
  {
    id: "credits_30",
    name: "30 créditos",
    priceCents: 18000,
    credits: 30,
    perks: ["Tudo do pacote anterior", "Desconto por volume", "Suporte VIP"],
  },
  {
    id: "credits_50",
    name: "50 créditos",
    priceCents: 25000,
    credits: 50,
    highlight: true,
    perks: ["Melhor custo-benefício", "Créditos vitalícios", "Suporte VIP"],
  },
  {
    id: "credits_100",
    name: "100 créditos",
    priceCents: 50000,
    credits: 100,
    perks: ["Melhor custo-benefício", "Créditos vitalícios", "Suporte VIP"],
  },
  {
    id: "credits_200",
    name: "200 créditos",
    priceCents: 100000,
    credits: 200,
    perks: ["Melhor custo-benefício", "Créditos vitalícios", "Suporte VIP"],
  },
  {
    id: "credits_500",
    name: "500 créditos",
    priceCents: 250000,
    credits: 500,
    perks: ["Melhor custo-benefício", "Créditos vitalícios", "Suporte VIP"],
  },
];

// Promoção relâmpago do plano Mensal (válida só hoje, até 23:59 no horário de Brasília).
export const MONTHLY_PROMO = {
  priceCents: 1500,
  endsAt: "2026-08-09T02:59:59.000Z", // 08/08/2026 23:59:59 BRT
  label: "Só hoje",
};

export function isMonthlyPromoActive(now: number = Date.now()) {
  // Desativado por padrão para usar os novos preços fixos do admin
  return false;
}

// Promoção relâmpago do plano Anual (válida só hoje, até 23:59 no horário de Brasília).
export const YEARLY_PROMO = {
  priceCents: 15000,
  endsAt: "2026-08-02T02:59:59.000Z", // 01/08/2026 23:59:59 BRT
  label: "Só hoje",
};

export function isYearlyPromoActive(now: number = Date.now()) {
  return false;
}

// Promoção de Natal: 01 a 15/12/2026, inclusive, horário de Brasília.
export const CHRISTMAS_QUARTERLY_PROMO = {
  priceCents: 5000,
  startsAt: "2026-12-01T03:00:00.000Z",
  endsAt: "2026-12-16T03:00:00.000Z", // limite exclusivo
  label: "Natal até 15/12",
};
export function isChristmasQuarterlyPromoActive(now: number = Date.now()) {
  return now >= Date.parse(CHRISTMAS_QUARTERLY_PROMO.startsAt) && now < Date.parse(CHRISTMAS_QUARTERLY_PROMO.endsAt);
}

/** Preço efetivo do plano considerando promoções ativas. */
export function effectivePriceCents(plan: PlanDefinition, now: number = Date.now()) {
  if (plan.id === "quarterly" && isChristmasQuarterlyPromoActive(now)) return CHRISTMAS_QUARTERLY_PROMO.priceCents;
  if (plan.id === "monthly" && isMonthlyPromoActive(now)) return MONTHLY_PROMO.priceCents;
  if (plan.id === "yearly" && isYearlyPromoActive(now)) return YEARLY_PROMO.priceCents;
  return plan.priceCents;
}

// Programa vigente: o INDICADOR acumula 30% do pagamento efetivo a
// cada renovação do indicado. A primeira compra não tem desconto extra.
export const REFERRAL_RECURRING_REWARD_RATE = 0.30;
// Mantido por compatibilidade com possíveis consumidores antigos.
export const REFERRAL_FIRST_PURCHASE_DISCOUNT = 0;


export function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
