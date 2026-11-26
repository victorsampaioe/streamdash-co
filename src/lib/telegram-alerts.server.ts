import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createHmac } from "node:crypto";

export type AlertEvent = "OFFLINE" | "ONLINE" | "UNSTABLE";

// Supplemental evidence only; failure or an old sample never delays or changes an incident.
async function recentPingFooter(data:AlertData):Promise<string>{
 const secret=process.env.CRON_SECRET;
 if(!secret)return "";
 try{
  const body=JSON.stringify({kind:"alert",event:data.event,category:data.kind??"server",context:"icmp_context_v1",dedupeKey:"ping_"+data.serverId,serverId:data.serverId});
  const stamp=String(Date.now());
  const signature=createHmac("sha256",secret).update(stamp+"."+body).digest("hex");
  const response=await fetch("https://streammonitor-doctor-ai.victorsampaio133.workers.dev/alert-ping-context",{method:"POST",headers:{"content-type":"application/json","x-guardian-timestamp":stamp,"x-guardian-signature":signature},body,signal:AbortSignal.timeout(3000)});
  if(!response.ok)return "";
  const {sample:s}=await response.json();
  if(!s||!["reachable","packet_loss","no_reply"].includes(s.status)||!Number.isFinite(Date.parse(s.checkedAt))||Date.now()-Date.parse(s.checkedAt)>20*60000||Date.parse(s.checkedAt)>Date.now())return "";
  const time=new Date(s.checkedAt).toLocaleTimeString("pt-BR",{timeZone:"America/Fortaleza",hour:"2-digit",minute:"2-digit"});
  const metric=(v:unknown,max:number)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max?v.toFixed(1).replace(".",","):null;
  const latency=metric(s.avgMs,120000),loss=metric(s.lossPct,100);
  const label=s.status==="reachable"?"Respondendo":s.status==="packet_loss"?"Perda de pacotes":"Sem resposta ICMP";
  return "\n\n<b>Conectividade de rede (medição às "+time+"):</b> "+label+
    (latency!==null?" · "+latency+" ms":"")+(loss!==null?" · "+loss+"% de perda":"")+
    ". Indicador complementar; não confirma sozinho disponibilidade ou queda.";
 }catch{return "";}
}

export interface AlertData {
  serverId: string;
  incidentId?: string;
  kind?: "server" | "dns";
  suppressAdminCopy?: boolean;
  event: AlertEvent;
  reason?: string;
  confirmNote?: string;
  timeOffline?: string;
  detectedAt?: string;
  regions?: string[];
}

/**
 * Motor central de notificações Telegram.
 * Garante que alertas sejam enviados apenas baseados no estado real do banco.
 */
export async function processTelegramAlert(data: AlertData) {
  const { serverId, incidentId, event } = data;
  // "servers.owner_id" não tem FK direta para "profiles" no banco do
  // Lovable: um join PostgREST profiles(...) faz TODOS os alertas falharem.
  const { data: server, error: sErr } = await supabaseAdmin
    .from("servers")
    .select("id, owner_id, name, host, iptv_username")
    .eq("id", serverId)
    .maybeSingle();
  if (sErr || !server) throw new Error(`Não foi possível consultar o servidor do alerta: ${sErr?.message ?? "inexistente"}`);
  const { data: profile, error: pErr } = await supabaseAdmin
    .from("profiles")
    .select("email, full_name")
    .eq("id", server.owner_id)
    .maybeSingle();
  if (pErr) console.warn("[TelegramAlert] Perfil opcional não encontrado", pErr.code);
  const serverView = { ...server, profiles: profile ?? null };

  const {isServiceActive}=await import("./service-status.server");
  if(!await isServiceActive(server.owner_id))return;
  // An orphan recovery is not a new customer-facing incident. Only recipients
  // who received the matching OFFLINE message can receive its recovery.
  let recoveryRecipients:Set<string>|null=null;
  if(event==="ONLINE"&&incidentId){
    const {data:incident,error:incidentError}=await supabaseAdmin.from("incidents")
      .select("id,server_id,started_at,ended_at,incident_type").eq("id",incidentId).maybeSingle();
    if(incidentError)throw new Error("Cannot verify recovery incident");
    if(!incident||incident.server_id!==serverId||!incident.ended_at)return;
    const recovered=Date.parse(incident.ended_at);
    if(!Number.isFinite(recovered)||Date.now()-recovered>60*60_000)return;
    const {data:latest,error:latestError}=await supabaseAdmin.from("incidents")
      .select("id").eq("server_id",serverId).eq("incident_type",data.kind??"server")
      .order("started_at",{ascending:false}).limit(1).maybeSingle();
    if(latestError)throw new Error("Cannot verify current incident");
    if(latest?.id!==incidentId)return;
    const {data:offline,error:offlineError}=await supabaseAdmin.from("notifications_log")
      .select("channel_id").eq("incident_id",incidentId)
      .eq("event",`tg_${data.kind??"server"}_offline`).eq("ok",true);
    if(offlineError)throw new Error("Cannot verify matching offline delivery");
    recoveryRecipients=new Set((offline??[]).map(row=>row.channel_id??"admin"));
    if(!recoveryRecipients.size)return;
  }
  const baseMessage = formatAlertMessage(serverView, data);
  // UNSTABLE não possui incidente offline (UUID). Deduplique por servidor,
  // destinatário e janela de 2h usando o log, sem inventar incident_id.
  const unstableWindow = event === "UNSTABLE" ? `_${Math.floor(Date.now() / (2 * 60 * 60_000))}` : "";
  const logEvent = `tg_${data.kind ?? "server"}_${event.toLowerCase()}${unstableWindow}`;
  const trackDelivery = !!incidentId || event === "UNSTABLE";

  // A entrega é idempotente POR CANAL, não por incidente inteiro.
  // Se um canal recebeu e outro falhou, somente o segundo é tentado novamente.
  const delivered = new Set<string>();
  let adminDelivered = false;
  let customerDelivered = false;
  if (trackDelivery) {
    let previousQuery = supabaseAdmin.from("notifications_log")
      .select("channel_id")
      .eq("event", logEvent).eq("ok", true);
    previousQuery = incidentId
      ? previousQuery.eq("incident_id", incidentId)
      : previousQuery.eq("server_id", serverId).is("incident_id", null);
    const { data: previous, error } = await previousQuery;
    if (error) throw new Error(`Falha ao consultar histórico de alertas: ${error.message}`);
    for (const item of previous ?? []) {
      if (item.channel_id) { delivered.add(item.channel_id); customerDelivered = true; }
      else adminDelivered = true;
    }
  }

  const { data: channels, error: channelsError } = await supabaseAdmin
    .from("alert_channels").select("id, target")
    .eq("owner_id", server.owner_id).eq("kind", "telegram").eq("enabled", true);
  if (channelsError) throw new Error(channelsError.message);

  // Keep every original alert immediate even when the model/quota is unavailable.
  // Skip LLM when every destination has already received this event.
  const eligibleChannels=(channels??[]).filter(c=>recoveryRecipients===null||recoveryRecipients.has(c.id));
  const adminEligible=!data.suppressAdminCopy&&(recoveryRecipients===null||recoveryRecipients.has("admin"));
  const pendingRecipients = eligibleChannels.some(c => !delivered.has(c.id))
    || (adminEligible && !adminDelivered);
  let message = baseMessage;
  if (pendingRecipients) {
    message += await recentPingFooter(data);
    try {
      const { explainTelegramAlert, guardianAlertFooter } = await import("./telegram-guardian.server");
      const explanation = await explainTelegramAlert({
        serverId: server.id, incidentId, event, kind: data.kind ?? "server",
        reason: data.reason, regions: data.regions
      });
      message += guardianAlertFooter(explanation);
    } catch {
      // If even formatting fails, never interrupt delivery of the verified alert.
    }
  }


  for (const channel of eligibleChannels) {
    if (delivered.has(channel.id)) continue;
    let ok = false;
    let response = "telegram_ok";
    try {
      await sendToTelegram(channel.target, message, {
        idempotencyKey: `monitor:${serverId}:${incidentId??`window-${Math.floor(Date.now()/(10*60_000))}`}:${channel.id}:${logEvent}`,
        serverId,incidentId,channelId:channel.id,alertEvent:logEvent
      });
      ok = true;
      customerDelivered = true;
    } catch (error) {
      response = error instanceof Error ? error.message.slice(0, 120) : "telegram_failed";
      console.error("[TelegramAlert] Entrega pendente para nova tentativa", serverId, response);
    }
    if (trackDelivery) {
      const { error: logError } = await supabaseAdmin.from("notifications_log")
        .insert({ incident_id: incidentId ?? null, server_id: serverId, channel_id: channel.id,
          event: logEvent, ok, response });
      if (logError) throw new Error(`Falha ao registrar entrega Telegram: ${logError.message}`);
    }
  }

  if (incidentId && event === "OFFLINE" && customerDelivered) {
    const { error: stateError } = await supabaseAdmin.from("incidents")
      .update({ alert_sent: true }).eq("id", incidentId);
    if (stateError) console.error("[TelegramAlert] Não foi possível marcar entrega", stateError);
  }

  if (adminEligible && !adminDelivered) {
    const ok = await notifyAdminAlert(serverView, data, message);
    if (trackDelivery) {
      const { error: logError } = await supabaseAdmin.from("notifications_log")
        .insert({ incident_id: incidentId ?? null, server_id: serverId, channel_id: null,
          event: logEvent, ok, response: ok ? "admin_ok" : "admin_failed" });
      if (logError) console.error("[TelegramAlert] Falha no log de entrega admin", logError);
    }
  }
}

function formatAlertMessage(server: any, data: AlertData): string {
  const observedAt = data.detectedAt ? new Date(data.detectedAt) : new Date();
  const now = Number.isFinite(observedAt.getTime()) ? observedAt : new Date();
  // Show the confirmed DNS probe timestamp in the Fortaleza timezone.
  const timeStr = now.toLocaleTimeString("pt-BR", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = now.toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" });
  
  const esc = (s: any) => String(s ?? "-").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]!));

  if (data.kind === "dns") {
    if (data.event === "OFFLINE") {
      return (
        `🚨 <b>STREAM MONITOR — DNS OFFLINE CONFIRMADO</b>\n\n` +
        `<b>Domínio:</b> <code>${esc(server.host)}</code>\n` +
        `<b>Servidor:</b> ${esc(server.name)}\n` +
        `<b>Status DNS:</b> 🔴 Não resolve\n` +
        `<b>Confirmação:</b> falhas consecutivas em resolvedores independentes\n` +
        `<b>Fontes:</b> ${esc(data.regions?.join(", ") || "DNS externos")}\n` +
        `<b>Horário:</b> ${timeStr} (${dateStr})\n\n` +
        `O estado do DNS não determina, sozinho, que o servidor IPTV está offline.`
      );
    }
    if (data.event === "ONLINE") {
      return (
        `✅ <b>STREAM MONITOR — DNS RESTABELECIDO</b>\n\n` +
        `<b>Domínio:</b> <code>${esc(server.host)}</code>\n` +
        `<b>Servidor:</b> ${esc(server.name)}\n` +
        `<b>Tempo de falha:</b> ${esc(data.timeOffline || "N/A")}\n` +
        `<b>Confirmação:</b> 2 verificações DNS saudáveis consecutivas\n` +
        `<b>Recuperação detectada:</b> ${timeStr} (${dateStr})`
      );
    }
  }

  if (data.event === "OFFLINE") {
    return (
      `🚨 <b>Stream Monitor - OFFLINE CONFIRMADO</b>\n\n` +
      `<b>Servidor:</b> ${esc(server.name)}\n` +
      `<b>Status:</b> 🔴 OFFLINE\n` +
      `<b>Motivo:</b> ${esc(data.reason)}\n` +
      `<b>Regiões que confirmaram:</b> ${data.regions?.join(", ") || "Sondas de disponibilidade"}\n` +
      `<b>Horário:</b> ${timeStr} (${dateStr})\n` +
      `<b>Revendedor:</b> ${esc(server.profiles?.full_name)}\n` +
      `<b>Host:</b> <code>${esc(server.host)}</code>\n` +
      `<b>IPTV configurado:</b> ${server.iptv_username ? "Sim ✅" : "Não ❌"}`
    );
  } else if (data.event === "ONLINE") {
    return (
      `✅ <b>SERVIDOR RESTABELECIDO</b>\n\n` +
      `<b>Servidor:</b> ${esc(server.name)}\n` +
      `<b>Status:</b> 🟢 ONLINE\n` +
      `<b>Tempo offline:</b> ${data.timeOffline || "N/A"}\n` +
      `<b>Horário do retorno:</b> ${timeStr}\n` +
      `<b>Host:</b> <code>${esc(server.host)}</code>\n\n` +
      `O monitoramento confirmou a recuperação do serviço nas verificações disponíveis.`
    );
  }

  if (data.event === "UNSTABLE") {
    return (
      `⚠️ <b>Stream Monitor - SERVIDOR INSTÁVEL</b>\n\n` +
      `<b>Servidor:</b> ${esc(server.name)}\n` +
      `<b>Status:</b> 🟠 OSCILANDO / COM FALHAS\n` +
      `<b>Motivo:</b> ${esc(data.reason)}\n` +
      `<b>Horário:</b> ${timeStr} (${dateStr})\n` +
      `<b>Host:</b> <code>${esc(server.host)}</code>`
    );
  }

  return `⚠️ <b>Aviso Stream Monitor</b>: ${esc(server.name)} - ${data.event}`;
}

async function sendToTelegram(
  target:string,text:string,meta:import("./telegram-outbox.server").TelegramRetryMeta
) {
  const {enqueueTelegramRetry}=await import("./telegram-outbox.server");
  // An already scheduled delivery must not be sent again by the old retry cycle.
  if(meta.idempotencyKey){
    const {data:existing,error}=await supabaseAdmin.from("telegram_outbox")
      .select("status").eq("idempotency_key",meta.idempotencyKey).maybeSingle();
    if(error)throw new Error("telegram_queue_check_failed");
    if(existing?.status==="sent")return;
    if(existing?.status==="pending"||existing?.status==="processing"||existing?.status==="sending")
      throw new Error("telegram_delivery_queued");
    if(existing?.status==="dead")throw new Error("telegram_delivery_dead_letter");
  }
  // Persist BEFORE any network send. The unique key and atomic claim are
  // shared by regional reports, legacy cron and Cloudflare Queue retries.
  const {queued}=await enqueueTelegramRetry(target,text,null,"monitor_alert",meta);
  // Being queued is not delivered. Only the outbox worker marks success.
  throw new Error(queued?"telegram_delivery_queued":"telegram_delivery_dead_letter");
}

async function notifyAdminAlert(server: any, data: AlertData, userMessage: string) {
  const adminToken = process.env.TELEGRAM_BOT_TOKEN;
  const adminChatId = process.env.ADMIN_TELEGRAM_CHAT_ID;
  if (!adminToken || !adminChatId) return false;

  const adminMsg = `🛡 <b>ADMIN LOG - MONITOR</b>\n` +
    `Usuário: ${server.profiles?.email || "N/A"}\n` +
    `ID Servidor: <code>${server.id}</code>\n\n` +
    userMessage;

  try {
    const eventKey=`tg_${data.kind??"server"}_${data.event.toLowerCase()}`;
    await sendToTelegram(adminChatId,adminMsg,{
      idempotencyKey:`monitor-admin:${server.id}:${data.incidentId??`window-${Math.floor(Date.now()/(10*60_000))}`}:${eventKey}`,
      serverId:server.id,incidentId:data.incidentId,alertEvent:eventKey
    });
    return true;
  } catch (error) {
    console.error("[TelegramAlert] Falha de envio ao administrador", error);
    return false;
  }
}

/**
 * Função para testes manuais via Painel Admin
 */
export async function sendTestAlert(userId: string, event: AlertEvent = "OFFLINE") {
  const { data: server } = await supabaseAdmin
    .from("servers")
    .select("id")
    .eq("owner_id", userId)
    .limit(1)
    .maybeSingle();

  if (!server) throw new Error("Usuário não possui servidores para teste.");

  await processTelegramAlert({
    serverId: server.id,
    event,
    reason: "Teste manual via painel admin",
    regions: ["Teste-Local"],
    timeOffline: event === "ONLINE" ? "5 minutos" : undefined
  });
}
