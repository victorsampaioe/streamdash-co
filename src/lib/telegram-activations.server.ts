/**
 * AtiveAPP Telegram storefront. App metadata is fetched from Cloudflare D1,
 * never from Lovable storage. No provider credentials, provider write calls,
 * payment debits or registration records are handled by this module.
 *
 * Telegram chat -> owner binding remains the existing verified account link
 * until the independent auth service has been migrated to Cloudflare.
 */
import { resolveUserByChatId, esc } from "@/lib/telegram-commands.server";
import { normalizeActivationMac } from "@/lib/activation-mac";
import { activationIdentifierKind, normalizeActivationIdentifier } from "@/lib/activation-identifier";

const EDGE = "https://streammonitor-app-activations.victorsampaio133.workers.dev";
const SITE = "https://streammonitor.site/app/ativacao-aplicativos";
const ID = /^[A-Za-z0-9_-]{5,90}$/;

type App = { id: string; name: string; module: string | null; priceCents: number | null };
type Keyboard = { inline_keyboard: Array<Array<{ text: string; callback_data?: string; url?: string }>> };
type ForceReply = { force_reply: true; selective: false; input_field_placeholder: string };
export type ActivationBotReply = { text: string; keyboard?: Keyboard | ForceReply };
// selective=false: the selection message is a new message with no mention and no
// reply-to target, so a selective prompt would never open the Reply UI for the
// private-chat user.
export const MAC_FORCE_REPLY: ForceReply = { force_reply: true, selective: false, input_field_placeholder: "Digite o MAC ou envie uma foto" };
/** Text that the user probably meant as a MAC (6 pairs or 12 chars), valid or not. */
export function looksLikeMacAttempt(text: string): boolean {
  const t = text.trim();
  return t.length <= 32 && (/^([0-9A-Za-z]{2}[:\-\s.]?){5}[0-9A-Za-z]{2}$/.test(t));
}
/** Guidance for loose text outside the reply flow. Never returns the link code. */
export function activationLooseTextReply(text: string): ActivationBotReply {
  if (looksLikeMacAttempt(text)) {
    const valid = normalizeActivationMac(text);
    return { text: (valid ? "📺 Recebi um MAC, mas ele não está vinculado a nenhum aplicativo.\n\n"
        : "⚠️ <b>MAC inválido.</b> O MAC aceita apenas números <b>0-9</b> e letras <b>A-F</b> (12 caracteres). Ex.: <code>24:FC:E5:0B:03:36</code>.\n\n")
      + "Para ativar: envie /ativacaoAplicativo, toque no aplicativo e <b>responda à mensagem do aplicativo</b> com o MAC." };
  }
  return { text: "ℹ️ Não entendi esta mensagem.\n\nPara ativar um aplicativo envie /ativacaoAplicativo e responda à mensagem do aplicativo com o MAC. Para ver os comandos, envie /ajuda." };
}
type CatalogReply = { items: App[]; page: number; hasMore: boolean; configured: boolean; live: boolean };
const price = (n: number | null) => Number.isSafeInteger(n) && n! > 0
  ? (n! / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
  : "A definir";

async function requestJSON(path: string): Promise<any> {
  const r = await fetch(EDGE + path, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error("app_catalog_service_unavailable");
  return r.json();
}
async function ownerForChat(chatId: string | number) {
  const chat = String(chatId);
  if (!/^[1-9]\d{4,15}$/.test(chat)) return null;
  return resolveUserByChatId(chat);
}
const notLinked: ActivationBotReply = { text:
  '🔒 <b>Telegram ainda não vinculado à sua conta.</b>\n\n' +
  'Conecte o chat em <a href="https://streammonitor.site/app/alerts">Stream Monitor → Alertas</a>.' };
async function appById(appId: string): Promise<App | null> {
  if (!ID.test(appId)) return null;
  try {
    const out = await requestJSON("/v1/telegram/app?id=" + encodeURIComponent(appId));
    const a: App = out?.app;
    if (!a || a.id !== appId || typeof a.name !== "string" || a.name.length > 150) return null;
    return a;
  } catch { return null; }
}
export async function beginActivationBot(
  chatId: string | number, args = "", page = 1
): Promise<ActivationBotReply> {
  if (!(await ownerForChat(chatId))) return notLinked;
  const search = args.trim().replace(/\s+/g, " ").slice(0,65);
  const normalized = Math.max(1,Math.min(40,Math.floor(page)||1));
  let catalog: CatalogReply;
  try {
    catalog = await requestJSON("/v1/telegram/catalog?page=" + normalized
      + (search ? "&q=" + encodeURIComponent(search) : ""));
  } catch {
    return { text: "⚠️ Não foi possível carregar os aplicativos na Cloudflare agora. Tente /ativacaoAplicativo novamente." };
  }
  if (!Array.isArray(catalog.items) || !catalog.items.length) {
    return { text: "📱 <b>Ativação de Aplicativos</b>\n\n"
      + (search ? "Nenhum aplicativo encontrado para <b>" + esc(search) + "</b>.\n\n"
        : "Nenhum aplicativo com preço válido foi recebido na última atualização da API. Consulte novamente após a sincronização.\n\n")
      + '🌐 <a href="' + SITE + '">Abrir a central no site</a>\n\n'
      + "⚠️ Sempre confira o MAC. Saldo da carteira é devolvido uma única vez quando o fornecedor confirma dados incorretos; Pix direto não tem devolução automática." };
  }
  const listed = catalog.items.filter((a: App) => ID.test(String(a.id)) && !!a.name).slice(0,8);
  const rows: Keyboard["inline_keyboard"] = listed.filter((a: App) => a.id.length <= 48)
    .map((a: App) => [{
      text: "📱 " + a.name.slice(0,38),
      callback_data: "aa:app:" + a.id,
    }]);
  const nav: Array<{ text: string; callback_data: string }> = [];
  if (normalized > 1 && !search) nav.push({ text: "◀ Anterior", callback_data: "aa:page:" + (normalized - 1) });
  if (catalog.hasMore && !search) nav.push({ text: "Próxima ▶", callback_data: "aa:page:" + (normalized + 1) });
  if (nav.length) rows.push(nav);
  const descriptions = listed.map((a: App, i: number) =>
    (i + 1) + ". <b>" + esc(a.name.slice(0,85)) + "</b> — " + esc(price(a.priceCents))
  ).join("\n");
  return {
    text: "📱 <b>Ativação de Aplicativos — Stream Monitor</b>\n\n"
      + (search ? "🔎 Busca: <b>" + esc(search) + "</b>\n\n" : "")
      + descriptions + "\n\n"
      + "👆 Toque no nome do aplicativo para ver os detalhes.\n"
      + "🔎 Buscar: <code>/ativacaoAplicativo buscar IBO</code>\n"
      + "⚠️ <b>Confira o MAC: em caso de erro confirmado pelo fornecedor, o pagamento com saldo volta uma vez por pedido.</b>\n\n"
      + (catalog.live ? "Consulte a etapa de pagamento antes da ativação." : "🛠️ Ativações pagas ainda não estão liberadas.")
      + "\n\n" + '🌐 <a href="' + SITE + '">Ver todos no site</a>',
    keyboard: rows.length ? { inline_keyboard: rows } : undefined,
  };
}
export async function activationBotCallback(chatId: string | number, data: string, messageText = ""): Promise<ActivationBotReply> {
  if (!(await ownerForChat(chatId))) return notLinked;
  const page = /^aa:page:(\d{1,2})$/.exec(data);
  if (page) return beginActivationBot(chatId, "", Number(page[1]));
  const select = /^aa:app:([A-Za-z0-9_-]{5,48})$/.exec(data);
  if (select) {
    const a = await appById(select[1]);
    if (!a) return { text: "⚠️ Este aplicativo não está disponível. Envie /ativacaoAplicativo para atualizar a lista." };
    if (activationIdentifierKind(a.id) === "email") return {
      text: "📱 <b>" + esc(a.name) + "</b>\n"
        + "💰 Valor: <b>" + esc(price(a.priceCents)) + "</b>\n\n"
        + "📧 Este aplicativo é ativado pelo <b>Gmail</b>, não pelo MAC.\n"
        + "Faça esta ativação pelo site, informando o Gmail e a senha cadastrados no aplicativo.\n\n"
        + '🌐 <a href="' + SITE + '">Ativar pelo site</a>',
    };
    return {
      text: "📱 <b>" + esc(a.name) + "</b>\n"
        + "💰 Valor: <b>" + esc(price(a.priceCents)) + "</b>\n\n"
        + "✅ Este aplicativo exige somente o <b>MAC</b>. Não precisa de KEY.\n"
        + "⚠️ <b>Saldo da carteira devolvido uma vez por pedido com erro confirmado pelo fornecedor. Pix direto não tem devolução automática.</b>\n\n"
        + "↩️ <b>Responda a ESTA mensagem com o MAC ou uma foto nítida da tela do dispositivo.</b>\n"
        + "Exemplo: <code>24:FC:E5:0B:03:36</code>\n\n"
        + "APP-ID: " + esc(a.id),
      keyboard: MAC_FORCE_REPLY,
    };
  }
  const confirm = /^aa:confirm:([A-Za-z0-9_-]{5,45})$/.exec(data);
  if (confirm) {
    const app = await appById(confirm[1]);
    const msgId = /^APP-ID:\s*([A-Za-z0-9_-]{5,90})$/m.exec(messageText)?.[1];
    const mac = /^MAC:\s*([A-Za-z0-9:]{17})$/m.exec(messageText)?.[1];
    if (!app || msgId !== app.id || !mac || normalizeActivationIdentifier(app.id,mac)!==mac)
      return { text: "⚠️ Os dados desta solicitação não puderam ser confirmados. Reinicie com /ativacaoAplicativo." };
    // The actual Pix is emitted only on the user's next explicit button tap.
    // Callback data is restricted to <64 bytes (Telegram limit).
    const macHex = mac.replace(/:/g,"");
    const callbackData = "aa:pix:" + app.id + ":" + macHex;
    const balanceCallback = "aa:bal:" + app.id + ":" + macHex;
    const validPrice=Number.isSafeInteger(app.priceCents)&&Number(app.priceCents)>=100;
    const inline = callbackData.length <= 64
      ? [...(validPrice?[[{text:"💳 Pagar com saldo da carteira",callback_data:balanceCallback}]]:[]),[{text:"💠 Gerar Pix aqui no Telegram",callback_data:callbackData}],
         [{text:"🌐 Alternativa: abrir o site",url:SITE}]]
      : [[{text:"🌐 Abrir pagamento no Stream Monitor",url:SITE}]];
    return {
      text:"✅ <b>Dados conferidos</b>\n\n"+
        "📱 Aplicativo: <b>"+esc(app.name)+"</b>\n"+
        "📺 MAC: <code>"+mac+"</code>\n"+
        "💰 Preço: <b>"+esc(price(app.priceCents))+"</b>\n\n"+
        "💳 <b>Escolha pagar com saldo ou gerar Pix.</b>\n"+
        "A cobrança será vinculada à sua conta do Stream Monitor.\n"+
        "⚠️ Confira o MAC antes de pagar. Saldo da carteira devolvido uma vez por pedido com erro confirmado pelo fornecedor. Pix direto não tem devolução automática.\n\n"+
        "APP-ID: "+esc(app.id)+"\n"+
        "MAC: "+mac+"\n"+
        "VALOR-CENTAVOS: "+String(app.priceCents??0),
      keyboard:{inline_keyboard:inline}
    };
  }
  return { text: "Menu expirado ou inválido. Envie /ativacaoAplicativo para consultar os aplicativos." };
}
/** MAC must be a direct reply to a real bot message containing the selected app ID. */
export async function reviewActivationMacReply(
  chatId: string | number, macText: string, repliedBotMessage: string
): Promise<ActivationBotReply | null> {
  const match = /^APP-ID:\s*([A-Za-z0-9_-]{5,90})$/m.exec(repliedBotMessage);
  if (!match) return null;
  if (!(await ownerForChat(chatId))) return notLinked;
  const app = await appById(match[1]);
  if (!app) return { text: "⚠️ Aplicativo inválido. Envie /ativacaoAplicativo para escolher novamente." };
  if (activationIdentifierKind(app.id) === "email")
    return { text: "📧 O <b>" + esc(app.name) + "</b> é ativado pelo Gmail e senha, não pelo MAC. Faça esta ativação pelo site ou pelo WhatsApp: " + SITE };
  const mac = normalizeActivationIdentifier(app.id,macText);
  if (!mac) return { text: "⚠️ <b>MAC inválido.</b>\n\nConfira os seis pares do identificador exibido no aplicativo. O IBO Player pode ter letras de A-Z; outros apps usam A-F. Envie /ativacaoAplicativo, escolha o aplicativo e responda à mensagem dele. Ex.: <code>24:FC:E5:0B:03:36</code>." };
  const row = app.id.length <= 45 ? [{ text: "✅ Conferi o MAC", callback_data: "aa:confirm:" + app.id }] : [];
  return {
    text: "🔍 <b>Confira antes de ativar</b>\n\n"
      + "📱 Aplicativo: <b>" + esc(app.name) + "</b>\n"
      + "📺 MAC: <code>" + mac + "</code>\n"
      + "💰 Preço: <b>" + esc(price(app.priceCents)) + "</b>\n\n"
      + "⚠️ <b>ATENÇÃO: confira o MAC. Saldo devolvido uma única vez se o fornecedor confirmar dados incorretos.</b>\n\n"
      + "🔒 Nenhum Pix foi gerado. Confirme o MAC e toque em Gerar Pix para solicitar a cobrança.\n\n"
      + "APP-ID: " + esc(app.id) + "\n"
      + "MAC: " + mac,
    keyboard: row.length ? { inline_keyboard: [row] } : undefined,
  };
}
