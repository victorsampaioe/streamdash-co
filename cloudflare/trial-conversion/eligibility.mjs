// Pure eligibility policy for a future authoritative Cloudflare trial source.
// No outbound delivery, no dependence on migration mirrors.
export const HOUR = 3600000;
export function nextTrialNotice(account, now) {
  if (!account || account.authoritative !== true || account.emailVerified !== true ||
      account.activeAccess !== false || account.marketingConsent !== true ||
      account.unsubscribed !== false || account.trialGranted !== true ||
      !Number.isFinite(now)) return null;
  const start=Date.parse(account.createdAt), end=Date.parse(account.trialExpiresAt);
  if (!Number.isFinite(start)||!Number.isFinite(end)||end-start!==24*HOUR||now<start) return null;
  if (now>=end && now<end+HOUR) return "expired";
  if (now>=end-3*HOUR && now<end) return "expiring";
  if (now<start+HOUR) return "welcome";
  return null;
}
export const trialNoticeMessages = {
 welcome: {subject:"Seu teste de ativação começou!",text:"Acesse a ferramenta de ativação de aplicativos por 24 horas a partir do cadastro. As licenças são pagas normalmente. Conheça os preços em https://streammonitor.site/app/ativacao-aplicativos"},
 expiring:{subject:"Seu teste termina em até 3 horas",text:"Aproveite o período restante. Para continuar ativando aplicativos e liberar outras ferramentas, conheça o plano mensal de R$ 25 em https://streammonitor.site/app/subscription"},
 expired:{subject:"Continue usando o Stream Monitor",text:"Seu teste de ativação terminou. Você pode consultar os preços e escolher seu plano de R$ 25/mês em https://streammonitor.site/app/subscription"}
};
