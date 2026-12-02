// Envio de alertas IPTV pelos canais do dono do servidor (Telegram/Discord/Webhook/Email).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createHash } from "node:crypto";
import { formatIptvAlertMessage, type IptvNoticeItem } from "./iptv-telegram-format";

export type IptvAlertItem = IptvNoticeItem;

/** Compatibilidade: um único alerta. */
export async function notifyServerIptvAlert(serverId: string, title: string, detail: string) {
  return notifyServerIptvAlerts(serverId, [{ title, detail }]);
}

/** Envia UMA mensagem consolidada com todos os problemas detectados no servidor. */
export async function notifyServerIptvAlerts(serverId: string, items: IptvAlertItem[], deliveryKey?: string) {
  if (!items.length) return;
  const { data: server } = await supabaseAdmin
    .from("servers").select("id, owner_id, name, host, iptv_username, iptv_password").eq("id", serverId).maybeSingle();
  if (!server) return;
  const {getActiveOwnerIds}=await import("./service-status.server");
  if(!(await getActiveOwnerIds([server.owner_id])).has(server.owner_id))return;

  const displayServer = {
    name: server.name, host: server.host,
    hasCredentials: Boolean(server.iptv_username && server.iptv_password),
  };
  const observedAt = new Date();
  // Admin receives the owner identity; reseller messages omit private email.
  // Both versions share the exact same clear, HTML-escaped alert details.
  const message = formatIptvAlertMessage(displayServer, items, { observedAt, mode: "html" });
  const plainMessage = formatIptvAlertMessage(displayServer, items, { observedAt, mode: "plain" });
  // Admin and reseller copies must use the SAME audited Telegram outbox.
  // The old direct notifyAdmin() return status was ignored, so a missing
  // ADMIN_TELEGRAM_CHAT_ID or a rejected Telegram response was invisible.
  let adminMessage = message;
  try {
    const { data: prof } = await supabaseAdmin.from("profiles")
      .select("full_name, email").eq("id", server.owner_id).maybeSingle();
    adminMessage = formatIptvAlertMessage(displayServer, items, {
      observedAt, mode: "html", admin: true,
      owner: { name: prof?.full_name, email: prof?.email },
    });
  } catch (error) {
    console.warn("[iptv-alert] failed to format admin alert",
      error instanceof Error ? error.name : "unknown");
  }

  const { data: channels, error: channelsError } = await supabaseAdmin
    .from("alert_channels").select("id,kind,target,owner_id")
    .eq("owner_id", server.owner_id).eq("enabled", true);
  if (channelsError) throw new Error("iptv_reseller_channels_unavailable");

  // Admin recipients are identified by the official roles table, not by a
  // hard-coded chat id. Each receives their own auditable delivery record.
  const { data: admins, error: adminRolesError } = await supabaseAdmin
    .from("user_roles").select("user_id").eq("role", "admin");
  if (adminRolesError) throw new Error("iptv_admin_roles_unavailable");
  const adminIds = [...new Set((admins ?? []).map(a => a.user_id))];
  const { data: adminChannels, error: adminChannelError } = adminIds.length
    ? await supabaseAdmin.from("alert_channels")
        .select("id,kind,target,owner_id")
        .in("owner_id", adminIds).eq("kind", "telegram").eq("enabled", true)
    : { data: [], error: null };
  if (adminChannelError) throw new Error("iptv_admin_channels_unavailable");

  const recipients = new Map<string, { id: string; kind: string; target: string; admin: boolean }>();
  // Compare destination, not channel row ID. An admin may also own this
  // server; prefer the reseller copy so no private identity is sent twice.
  const recipientKey = (kind:string,target:string) => kind+"|"+target.trim();
  for (const ch of channels ?? []) {
    if (ch.target?.trim()) recipients.set(recipientKey(ch.kind,ch.target), { id: ch.id, kind: ch.kind, target: ch.target.trim(), admin: false });
  }
  for (const ch of adminChannels ?? []) {
    if (!ch.target?.trim()) continue;
    const key=recipientKey(ch.kind,ch.target);
    if (!recipients.has(key)) recipients.set(key, { id: ch.id, kind: ch.kind, target: ch.target.trim(), admin: true });
  }
  if (!recipients.size) return;

  // Only a verified Telegram API response may mark a message delivered.
  // Persisting the outbox before sending lets the Cloudflare Queue retry on
  // transport failures; a unique event+channel key prevents duplicate alerts.
  const eventFingerprint = createHash("sha256").update(
    deliveryKey ?? items.map(i => [i.kind ?? "", i.title, i.detail ?? ""].join("|")).sort().join("\\n")
  ).digest("hex");

  let telegramQueued = 0;
  const results = await Promise.allSettled([...recipients.values()].map(async ch => {
    if (ch.kind === "telegram") {
      const digest = createHash("sha256")
        .update(["iptv", serverId, ch.target, eventFingerprint].join(":")).digest("hex");
      const { error } = await supabaseAdmin.from("telegram_outbox" as any).upsert({
        idempotency_key: "iptv:" + digest,
        target: ch.target, text: ch.admin ? adminMessage : message,
        source: ch.admin ? "iptv_admin_alert" : "iptv_alert",
        status: "pending", attempts: 0, max_attempts: 7,
        next_attempt_at: new Date().toISOString(),
        server_id: serverId, channel_id: ch.id,
        alert_event: "iptv_" + (items[0]?.kind ?? "alert"),
      }, { onConflict: "idempotency_key", ignoreDuplicates: true });
      if (error) throw new Error("iptv_telegram_queue_insert_failed");
      telegramQueued++;
    } else if (ch.kind === "discord") {
      const response = await fetch(ch.target, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "StreamMonitor IPTV", content: plainMessage }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("iptv_discord_http_" + response.status);
    } else if (ch.kind === "webhook") {
      const response = await fetch(ch.target, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "iptv_alert", server_id: serverId, items, at: new Date().toISOString() }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("iptv_webhook_http_" + response.status);
    }
  }));
  for (const result of results) {
    if (result.status === "rejected") {
      console.warn("[iptv-alert] channel delivery enqueue failed",
        result.reason instanceof Error ? result.reason.message.slice(0, 100) : "unknown");
    }
  }
  if (telegramQueued) {
    // Fast lane: send immediately through the same atomic outbox claim used
    // by Cloudflare Queue. A second dispatcher cannot send the same row.
    const { processTelegramOutbox } = await import("./telegram-outbox.server");
    try {
      await processTelegramOutbox(5);
    } catch (error) {
      console.warn("[iptv-alert] immediate delivery deferred to queue",
        error instanceof Error ? error.message : "unknown");
    }
  }
  if (results.some(r => r.status === "rejected")) {
    throw new Error("iptv_alert_one_or_more_channels_failed");
  }
}

/** Every new catalogue item is included, with bounded messages and durable delivery. */
export async function notifyNewContents(serverId: string, items: {kind:string;name:string;category:string|null}[], eventKey: string) {
  if (!items.length) return;
  const {data:server,error:serverError}=await supabaseAdmin.from("servers").select("id,owner_id,name").eq("id",serverId).maybeSingle();
  if(serverError)throw new Error("iptv_notification_server_lookup_failed");
  if(!server)return;
  const {getActiveOwnerIds}=await import("./service-status.server");
  if(!(await getActiveOwnerIds([server.owner_id])).has(server.owner_id))return;
  const {data:channels,error:channelError}=await supabaseAdmin.from("alert_channels").select("id,target").eq("owner_id",server.owner_id).eq("kind","telegram").eq("enabled",true);
  if(channelError)throw new Error("iptv_notification_channels_failed");
  const esc=(v:string)=>v.replace(/[<>&]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]!));
  const header="🔥 <b>Atualizações de catálogo</b>\nServidor: "+esc(String(server.name).slice(0,150))+"\n\n";
  const footer="\n\nConfira no painel: streammonitor.site/app/inteligencia";
  const chunks:string[]=[];
  let body="";
  for(const item of items){
    const label=item.kind==="live"?"📡 Canal":item.kind==="series"?"📺 Série":item.kind==="vod"?"🎬 Filme":"🔔 Aviso";
    const line=label+": "+esc(String(item.name).slice(0,450))+"\n";
    if(body&&header.length+body.length+line.length+footer.length>3200){chunks.push(body);body="";}
    body+=line;
  }
  if(body)chunks.push(body);
  const recipients=new Map<string,string>();
  for(const channel of channels??[])if(channel.target?.trim())recipients.set(channel.target.trim(),channel.id);
  for(const [target,channelId] of recipients){
    for(let offset=0;offset<chunks.length;offset+=50){
      const rows=chunks.slice(offset,offset+50).map((chunk,i)=>({
        idempotency_key:"iptv-catalog:"+createHash("sha256").update(JSON.stringify([serverId,eventKey,channelId,offset+i])).digest("hex"),
        target,text:header+chunk+footer,source:"iptv_catalog_update",status:"pending",attempts:0,max_attempts:7,next_attempt_at:new Date().toISOString(),server_id:serverId,channel_id:channelId,alert_event:"iptv_catalog_update"
      }));
      const {error}=await supabaseAdmin.from("telegram_outbox" as any).upsert(rows,{onConflict:"idempotency_key",ignoreDuplicates:true});
      if(error)throw new Error("iptv_catalog_outbox_enqueue_failed");
    }
  }
}

/** Compatibility for callers outside the catalogue synchronizer. */
export async function notifyNewContent(serverId: string, item: {kind:string;name:string;category:string|null}, _opts: {isRare?:boolean;isFirst?:boolean}={}) {
  const key=createHash("sha256").update(JSON.stringify([item,Math.floor(Date.now()/900000)])).digest("hex");
  return notifyNewContents(serverId,[item],key);
}

/** Processa a fila de notificações pendentes. Chamado via cron a cada 15 min. */
export async function flushIptvNotificationQueue() {
  const { data: pending } = await supabaseAdmin
    .from("iptv_notification_queue")
    .select("*, servers(name)")
    .is("sent_at", null)
    .order("created_at", { ascending: true })
    .limit(250);

  if (!pending?.length) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  const escapeHtml = (value: unknown) => String(value ?? "").replace(/[<>&]/g, ch => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[ch]!);

  // Agrupa por owner_id
  const byOwner: Record<string, any[]> = {};
  for (const item of pending) {
    if (!byOwner[item.owner_id]) byOwner[item.owner_id] = [];
    byOwner[item.owner_id].push(item);
  }

  for (const [ownerId, items] of Object.entries(byOwner)) {
    const { data: channels } = await supabaseAdmin
      .from("alert_channels").select("*").eq("owner_id", ownerId).eq("enabled", true).eq("kind", "telegram");
    
    if (!channels?.length) { failed += items.length; continue; }

    const movies = items.filter(i => i.kind === 'vod');
    const series = items.filter(i => i.kind === 'series');
    const servers = Array.from(new Set(items.map(i => i.servers?.name))).filter(Boolean);
    
    let message = "";
    if (items.length > 50) {
      message = `🔥 <b>${items.length} novos conteúdos detectados</b>\n\n` +
        `Muitas novidades foram encontradas nos últimos 15 minutos.\n\n` +
        `Veja o relatório completo no painel.\n` +
        `streammonitor.site/app/inteligencia`;
    } else {
      message = `🔥 <b>Novos conteúdos detectados</b>\n\n` +
        `Foram encontrados ${items.length} novos conteúdos:\n\n`;
      
      if (movies.length > 0) {
        message += `🎬 <b>Filmes:</b>\n` + movies.slice(0, 10).map(m => `• ${escapeHtml(m.name)}`).join("\n") + "\n";
        if (movies.length > 10) message += `<i>... e mais ${movies.length - 10} filmes</i>\n`;
        message += "\n";
      }

      if (series.length > 0) {
        message += `📺 <b>Séries:</b>\n` + series.slice(0, 10).map(s => `• ${escapeHtml(s.name)}`).join("\n") + "\n";
        if (series.length > 10) message += `<i>... e mais ${series.length - 10} séries</i>\n`;
        message += "\n";
      }

      if (servers.length > 0) {
        message += `🏆 <b>Primeiros servidores a adicionar:</b>\n${servers.map(escapeHtml).join(", ")}\n\n`;
      }

      message += `⏰ <b>Período:</b>\nÚltimos 15 minutos`;
    }

    const token = process.env.TELEGRAM_BOT_TOKEN;
    let allDelivered = true;
    for (const ch of channels) {
      let botToken = token ?? "";
      let chatId = ch.target?.trim() ?? "";
      if (chatId.includes(":")) { const [t, target] = chatId.split(":"); botToken = t; chatId = target; }
      if (!botToken || !chatId) { allDelivered = false; continue; }
      try {
        const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: "HTML" }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          allDelivered = false;
          console.error("[IPTV notifications] Telegram recusou envio", response.status);
        }
      } catch (error) {
        allDelivered = false;
        console.error("[IPTV notifications] Falha na entrega", error);
      }
    }

    // Só remove da fila depois de confirmação de todos os canais habilitados.
    // Em entrega parcial pode ocorrer repetição no próximo ciclo (at-least-once).
    if (allDelivered) {
      const { error } = await supabaseAdmin.from("iptv_notification_queue")
        .update({ sent_at: new Date().toISOString() } as never)
        .in("id", items.map(i => i.id));
      if (error) throw new Error(`Não foi possível confirmar fila IPTV: ${error.message}`);
      sent += items.length;
    } else {
      failed += items.length;
    }
  }
  return { sent, failed };
}
