import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * One-time institutional announcement. Targets all users with an enabled
 * Telegram channel, regardless of their subscription status.
 * The unique outbox key prevents redelivery on repeated dispatcher cycles.
 */
const EVENT = "activation_apps_launch_20261120";
const ENQUEUE_DEADLINE = Date.parse("2026-11-22T03:00:00Z");
const MESSAGE = [
  "🚀 <b>STREAM MONITOR — NOVIDADE LIBERADA!</b>",
  "",
  "📲 <b>Ativação de aplicativos diretamente no nosso painel!</b>",
  "Agora você pode escolher o reprodutor, informar o MAC e solicitar o Pix em um só lugar. Após o pagamento ser confirmado, o pedido segue para ativação.",
  "",
  "⭐ <b>5 aplicativos em destaque:</b>",
  "✅ IBO PLAYER — <b>R$ 10,00</b>",
  "✅ BOB PLAYER — <b>R$ 9,90</b>",
  "✅ SMARTONE IPTV — <b>R$ 13,50</b>",
  "✅ 9XTREAM 4K PLAYER — <b>R$ 9,90</b>",
  "✅ A PLUS PLAYER — <b>R$ 8,90</b>",
  "",
  "💳 <b>Ative pelo site:</b>",
  "https://streammonitor.site/app/ativacao-aplicativos",
  "",
  "🤖 <b>Ou pelo nosso bot:</b> envie /ativacaoAplicativo",
  "",
  "🔹 Estes são apenas alguns destaques: confira os demais aplicativos e valores vigentes no painel.",
  "ℹ️ A licença ativa o reprodutor; não inclui filmes, séries, canais ou assinatura de conteúdo.",
  "",
  "Para deixar de receber comunicados pelo bot, desative o canal Telegram nas configurações de alertas.",
].join("\n");

type Channel = { id: string; owner_id: string; target: string };

/** staggerMs > 0 spreads the deliveries (one chat every staggerMs) so it does not arrive as a burst. */
async function enqueueAnnouncementOnce(EVENT:string, ENQUEUE_DEADLINE:number, MESSAGE:string, staggerMs=0) {
  if (Date.now() >= ENQUEUE_DEADLINE) return { skipped: "deadline" };
  const { data: existingCampaign, error: campaignCheckError } = await supabaseAdmin.from("app_settings")
    .select("key").eq("key", EVENT).maybeSingle();
  if (campaignCheckError) throw new Error("activation_announcement_checkpoint_read_failed");
  if (existingCampaign) return { skipped: "already_queued" };
  // Honor channel opt-out, but never filter by paid, active or expired subscription.
  const targets = new Map<string, Channel>();
  for (let offset = 0; offset < 5000; offset += 250) {
    const { data, error } = await supabaseAdmin.from("alert_channels")
      .select("id,owner_id,target").eq("kind", "telegram").eq("enabled", true)
      .order("id", { ascending: true }).range(offset, offset + 249);
    if (error) throw new Error("activation_announcement_channels_unavailable");
    for (const ch of (data ?? []) as Channel[]) {
      const target = String(ch.target || "").trim();
      const chat = target.includes(":") ? target.slice(target.lastIndexOf(":") + 1) : target;
      if (!/^-?\d{5,20}$/.test(chat)) continue;
      if (!targets.has(chat)) targets.set(chat, { ...ch, target });
    }
    if ((data ?? []).length < 250) break;
  }
  if (!targets.size) return { eligible: 0, queued: 0 };
  let attempted = 0;
  for (const ch of targets.values()) {
    const chat = ch.target.includes(":")
      ? ch.target.slice(ch.target.lastIndexOf(":") + 1) : ch.target;
    const { error } = await supabaseAdmin.from("telegram_outbox" as any)
      .upsert({
        idempotency_key: `${EVENT}:${chat}`,
        source: EVENT,
        target: ch.target,
        text: MESSAGE,
        status: "pending",
        attempts: 0,
        max_attempts: 7,
        next_attempt_at: new Date(Date.now() + attempted * staggerMs).toISOString(),
        channel_id: ch.id,
        alert_event: EVENT,
        server_id: null,
        incident_id: null,
      }, { onConflict: "idempotency_key", ignoreDuplicates: true });
    if (error) throw new Error("activation_announcement_enqueue_failed");
    attempted++;
  }
  const { error: checkpointError } = await supabaseAdmin.from("app_settings")
    .upsert({ key: EVENT, value: { eligible: targets.size, attempted, queued_at: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (checkpointError) throw new Error("activation_announcement_checkpoint_write_failed");
  return { eligible: targets.size, attempted };
}

/** Preserve the original launch checkpoint and its deadline. */
export async function enqueueAppActivationLaunchOnce() {
  return enqueueAnnouncementOnce(EVENT, ENQUEUE_DEADLINE, MESSAGE);
}

const CHRISTMAS_EVENT = "christmas_quarterly_20261201";
const CHRISTMAS_DEADLINE = Date.parse("2026-12-16T03:00:00Z");
const CHRISTMAS_MESSAGE = [
  "🎄 <b>PROMOÇÃO DE NATAL — STREAM MONITOR</b>",
  "",
  "🎁 <b>3 meses de Stream Monitor por apenas R$ 50,00!</b>",
  "De R$ 65,00 por R$ 50,00. Economize R$ 15,00 no plano trimestral.",
  "",
  "✅ Clientes novos, ativos e inativos, inclusive revendedores.",
  "📅 De 01/12 até 15/12/2026 às 23h59 (horário de Brasília).",
  "💳 Aproveite ou renove pelo Pix no painel:",
  "https://streammonitor.site/app/subscription",
  "",
  "💙 Stream Monitor — Sempre inovando!",
  "",
  "Para deixar de receber comunicados pelo bot, desative o canal Telegram nas configurações de alertas.",
].join("\n");

export async function enqueueChristmasQuarterlyPromoOnce() {
  if (Date.now() < Date.parse("2026-12-01T03:00:00Z")) return { skipped: "not_started" };
  return enqueueAnnouncementOnce(CHRISTMAS_EVENT, CHRISTMAS_DEADLINE, CHRISTMAS_MESSAGE);
}

const ANNUAL_DNS_PRICE_EVENT = "annual_dns_price_update_20261201";
const ANNUAL_DNS_PRICE_MESSAGE = [
  "🚀 <b>STREAM MONITOR — NOVOS VALORES!</b>",
  "",
  "📱 <b>Ativação anual de aplicativos</b>",
  "💰 De R$ 150,00 por <b>R$ 120,00 por DNS</b>. Esse valor é pago apenas uma vez ao ano!",
  "✅ De R$ 2,00 por <b>R$ 1,90 mensais por cliente ativo</b>.",
  "",
  "Uma DNS, 16 aplicativos parceiros e o mesmo código de ativação.",
  "Valores para novas contratações, exclusivos para assinantes ativos do Stream Monitor.",
  "",
  "🔗 Confira: https://streammonitor.site/app/ativacao-anual",
  "",
  "Para deixar de receber comunicados pelo bot, desative o canal Telegram nas configurações de alertas.",
].join("\n");
export async function enqueueAnnualDnsPriceUpdateOnce() {
  return enqueueAnnouncementOnce(ANNUAL_DNS_PRICE_EVENT, Date.parse("2026-12-09T03:00:00Z"), ANNUAL_DNS_PRICE_MESSAGE);
}

const WHATSAPP_LAUNCH_EVENT = "whatsapp_launch_20261209";
const WHATSAPP_LAUNCH_MESSAGE = [
  "📲 <b>NOVIDADE NO STREAM MONITOR: AVISOS NO WHATSAPP!</b>",
  "",
  "Agora, além do Telegram, você recebe tudo direto no seu WhatsApp:",
  "",
  "🔴 <b>Servidor fora do ar</b> e 🟢 <b>servidor voltou</b>",
  "⏰ <b>Lembretes</b> antes da assinatura vencer",
  "✅ <b>Ativação de aplicativos</b>: enviada, confirmada ou com problema",
  "",
  "⚽ <b>Artes do dia prontas no WhatsApp</b>, com a sua logo e o seu número:",
  "• Jogos de futebol do dia",
  "• 🔥 <b>Destaque da Rodada</b>: artes individuais dos principais jogos",
  "• Basquete e UFC, quando tiver",
  "🎨 Você escolhe o tema da arte: roxo, azul ou vermelho.",
  "",
  "⚙️ Você escolhe o que quer receber. Ative em:",
  "https://streammonitor.site/app/whatsapp",
  "",
  "💡 Os avisos e as artes são para assinantes ativos. Se a sua assinatura venceu, renove no painel e ative o WhatsApp:",
  "https://streammonitor.site/app/subscription",
  "",
  "💙 Stream Monitor — Sempre inovando!",
  "",
  "Para deixar de receber comunicados pelo bot, desative o canal Telegram nas configurações de alertas.",
].join("\n");
/** Sent to every enabled Telegram channel (active and expired accounts), from 03:00 Brasília on 09/12,
 * one chat every 90 seconds so it never goes out as a burst. */
export async function enqueueWhatsappLaunchOnce() {
  if (Date.now() < Date.parse("2026-12-09T06:00:00Z")) return { skipped: "not_started" };
  return enqueueAnnouncementOnce(WHATSAPP_LAUNCH_EVENT, Date.parse("2026-12-11T03:00:00Z"), WHATSAPP_LAUNCH_MESSAGE, 90_000);
}

/* ---------- WhatsApp IA (assistente + PRO): aviso segmentado, 09/12 ---------- */
const WA_AI_EVENT = "whatsapp_ai_segmented_20261209";
const WA_AI_FOOTER = "Para deixar de receber comunicados pelo bot, desative o canal Telegram nas configurações de alertas.";
const WA_AI_ACTIVE_MESSAGE = [
  "📲 <b>NOVIDADE: ATENDIMENTO COM IA NO WHATSAPP!</b>",
  "",
  "O Stream Monitor agora atende você <b>24 horas pelo WhatsApp</b>, com inteligência artificial:",
  "📡 Veja se seus servidores estão online",
  "📱 Ative aplicativos (IBO, SmartOne, Bob e outros) e receba o Pix na hora",
  "💳 Recarregue a carteira e renove a assinatura",
  "🔴 Avisos de queda, ⏰ lembretes e ⚽ artes do dia com a sua logo",
  "",
  "✅ <b>Como ativar (1 minuto):</b>",
  "1️⃣ Acesse https://streammonitor.site/app/whatsapp",
  "2️⃣ Digite seu WhatsApp com DDD e toque em <b>Ativar avisos no WhatsApp</b>",
  "3️⃣ Você recebe uma mensagem de confirmação do nosso WhatsApp",
  "4️⃣ Responda <b>oi</b> nessa conversa e o menu aparece",
  "",
  "🚀 <b>WhatsApp IA PRO</b>: o mesmo atendimento com IA no WhatsApp da <b>sua empresa</b>, respondendo os <b>seus clientes</b> 24h.",
  "💰 R$ 99,90/mês — <b>R$ 89,90 para os 10 primeiros</b>",
  "👉 Veja a demonstração: https://streammonitor.site/app/whatsapp-pro",
  "",
  "💙 Stream Monitor — Sempre inovando!",
  "",
  WA_AI_FOOTER,
].join("\n");
const WA_AI_INACTIVE_MESSAGE = [
  "📲 <b>O STREAM MONITOR CHEGOU AO WHATSAPP!</b>",
  "",
  "Sentimos sua falta! 💙 Enquanto você esteve fora, lançamos:",
  "🤖 <b>Atendimento com IA 24h no WhatsApp</b>: veja seus servidores, ative aplicativos e pague no Pix sem sair da conversa",
  "🔴 <b>Avisos de queda</b> e 🟢 <b>retorno</b> dos servidores direto no WhatsApp",
  "⚽ <b>Artes do dia</b> prontas, com a sua logo e o seu número",
  "🚀 <b>WhatsApp IA PRO</b>: atendimento com IA no WhatsApp da sua empresa, para os seus clientes",
  "",
  "🔁 <b>Volte a assinar e libere tudo:</b>",
  "https://streammonitor.site/app/subscription",
  "🎄 Promoção de Natal: <b>3 meses por R$ 50,00</b> até 15/12.",
  "",
  "Depois de assinar, ative o WhatsApp em https://streammonitor.site/app/whatsapp",
  "",
  "💙 Stream Monitor — Sempre inovando!",
  "",
  WA_AI_FOOTER,
].join("\n");

/** Active subscribers get the how-to; expired/never-paid accounts get the come-back offer.
 * "Active" follows the WhatsApp PRO entitlement rule: paid active subscription, or reseller with credits. */
export async function enqueueWhatsappAiSegmentedOnce() {
  if (Date.now() >= Date.parse("2026-12-12T03:00:00Z")) return { skipped: "deadline" };
  const { data: done, error: doneErr } = await supabaseAdmin.from("app_settings").select("key").eq("key", WA_AI_EVENT).maybeSingle();
  if (doneErr) throw new Error("wa_ai_announcement_checkpoint_read_failed");
  if (done) return { skipped: "already_queued" };
  const byChat = new Map<string, Channel>();
  for (let offset = 0; offset < 5000; offset += 250) {
    const { data, error } = await supabaseAdmin.from("alert_channels")
      .select("id,owner_id,target").eq("kind", "telegram").eq("enabled", true)
      .order("id", { ascending: true }).range(offset, offset + 249);
    if (error) throw new Error("wa_ai_announcement_channels_unavailable");
    for (const ch of (data ?? []) as Channel[]) {
      const target = String(ch.target || "").trim();
      const chat = target.includes(":") ? target.slice(target.lastIndexOf(":") + 1) : target;
      if (/^-?\d{5,20}$/.test(chat) && !byChat.has(chat)) byChat.set(chat, { ...ch, target });
    }
    if ((data ?? []).length < 250) break;
  }
  const owners = [...new Set([...byChat.values()].map((c) => c.owner_id))];
  const active = new Set<string>();
  const nowIso = new Date().toISOString();
  for (let i = 0; i < owners.length; i += 200) {
    const ids = owners.slice(i, i + 200);
    const [subs, wallets, roles] = await Promise.all([
      supabaseAdmin.from("subscriptions").select("user_id").in("user_id", ids).eq("status", "active").neq("plan", "trial").gt("expires_at", nowIso),
      supabaseAdmin.from("reseller_wallet").select("reseller_id").in("reseller_id", ids).gt("credits", 0),
      supabaseAdmin.from("user_roles").select("user_id").in("user_id", ids).in("role", ["reseller", "sub_reseller"]),
    ]);
    // Fail closed: never send the "volte a assinar" text to a paying customer because a lookup failed.
    if (subs.error || wallets.error || roles.error) throw new Error("wa_ai_announcement_entitlement_unavailable");
    for (const s of subs.data ?? []) active.add(s.user_id);
    const resellers = new Set((roles.data ?? []).map((r) => r.user_id));
    for (const w of wallets.data ?? []) if (resellers.has(w.reseller_id)) active.add(w.reseller_id);
  }
  let n = 0, nActive = 0;
  for (const [chat, ch] of byChat) {
    const isActive = active.has(ch.owner_id);
    const { error } = await supabaseAdmin.from("telegram_outbox" as any).upsert({
      idempotency_key: `${WA_AI_EVENT}:${chat}`,
      source: WA_AI_EVENT,
      target: ch.target,
      text: isActive ? WA_AI_ACTIVE_MESSAGE : WA_AI_INACTIVE_MESSAGE,
      status: "pending",
      attempts: 0,
      max_attempts: 7,
      next_attempt_at: new Date(Date.now() + n * 60_000).toISOString(), // one chat per minute, no burst
      channel_id: ch.id,
      alert_event: WA_AI_EVENT,
      server_id: null,
      incident_id: null,
    }, { onConflict: "idempotency_key", ignoreDuplicates: true });
    if (error) throw new Error("wa_ai_announcement_enqueue_failed");
    n++; if (isActive) nActive++;
  }
  const { error: cpErr } = await supabaseAdmin.from("app_settings").upsert({ key: WA_AI_EVENT, value: { queued: n, active: nActive, inactive: n - nActive, queued_at: nowIso }, updated_at: nowIso }, { onConflict: "key" });
  if (cpErr) throw new Error("wa_ai_announcement_checkpoint_write_failed");
  return { queued: n, active: nActive };
}
