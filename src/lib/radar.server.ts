// Server-only helpers for the Radar Brasil dashboard. Professional incident monitoring.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type ExternalIncident = {
  provider: string;
  status: "operational" | "degraded" | "partial_outage" | "major_outage" | "maintenance" | "unknown";
  summary: string;
  description?: string;
  updated_at: string | null;
  last_check_at: string;
  url: string;
  impact?: string;
  recommendation?: string;
  active_incidents?: any[];
};

export type HistoricalIncident = {
  id: string;
  service_name: string;
  status: string;
  description: string;
  started_at: string;
  resolved_at: string | null;
  duration_minutes?: number;
};

const FEEDS: Array<{ provider: string; url: string; kind: "statuspage"; impact: string }> = [
  { provider: "Cloudflare",    url: "https://www.cloudflarestatus.com",   kind: "statuspage", impact: "DNS, CDN, Conexões externas" },
  { provider: "GitHub",        url: "https://www.githubstatus.com",       kind: "statuspage", impact: "Actions, Deploys, Repositórios" },
  { provider: "Discord",       url: "https://discordstatus.com",          kind: "statuspage", impact: "Comunidade, Bots" },
  { provider: "OpenAI",        url: "https://status.openai.com",          kind: "statuspage", impact: "API, Chat, Modelos IA" },
  { provider: "Twilio",        url: "https://status.twilio.com",          kind: "statuspage", impact: "SMS, Voz, Mensageria" },
  { provider: "Stripe",        url: "https://status.stripe.com",          kind: "statuspage", impact: "Pagamentos, Checkout" },
 ];

const STATUSPAGE_MAP: Record<string, ExternalIncident["status"]> = {
  none: "operational",
  minor: "degraded",
  major: "partial_outage",
  critical: "major_outage",
  maintenance: "maintenance",
};

/**
 * Public Atlassian Statuspage summary is free and combines indicator and
 * unresolved incidents in ONE response. Never infer a Brazilian ISP outage
 * from a global service status page.
 */
async function fetchStatuspage(provider: string, baseUrl: string, impact: string): Promise<ExternalIncident> {
  const checkedAt = new Date().toISOString();
  const unknown = (): ExternalIncident => ({
    provider, status: "unknown", summary: "Fonte não verificada",
    last_check_at: checkedAt, updated_at: null, url: baseUrl, impact, active_incidents: [],
  });
  try {
    const response = await fetch(`${baseUrl}/api/v2/summary.json`, {
      headers: { "Accept": "application/json", "User-Agent": "StreamMonitor-Radar/4.0" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok || !(response.headers.get("content-type") ?? "").includes("json")) return unknown();
    const data = await response.json() as {
      status?: { indicator?: string; description?: string };
      page?: { updated_at?: string };
      incidents?: Array<{ id?: string; name?: string; status?: string; impact?: string; updated_at?: string; shortlink?: string }>;
    };
    if (!data.status || typeof data.status.indicator !== "string") return unknown();
    const active = (Array.isArray(data.incidents) ? data.incidents : [])
      .filter(x => x && typeof x === "object" && ["investigating", "identified", "monitoring"].includes(x.status ?? ""))
      .slice(0, 8);
    const sourceStatus = STATUSPAGE_MAP[data.status.indicator] ?? "unknown";
    const status = sourceStatus === "operational" && active.length > 0 ? "degraded" : sourceStatus;
    return {
      provider, status, summary: data.status.description ?? "Estado informado pela fonte",
      description: active[0]?.name,
      updated_at: data.page?.updated_at ?? active[0]?.updated_at ?? null,
      last_check_at: checkedAt,
      url: baseUrl,
      impact,
      active_incidents: active,
      recommendation: active.length ? "Verifique o incidente oficial e compare com suas próprias sondas." : undefined,
    };
  } catch {
    return unknown();
  }
}

async function syncExternalIncidents(incidents: ExternalIncident[]) {
  const now = new Date().toISOString();
  for (const inc of incidents) {
    const { data: active } = await supabaseAdmin
      .from("external_service_incidents")
      .select("*")
      .eq("service_name", inc.provider)
      .is("resolved_at", null)
      .maybeSingle();

    // Falha na consulta não significa queda do provedor: preserve o incidente até obter nova confirmação.
    if (inc.status === "unknown") continue;
    if (inc.status !== "operational") {
      if (!active) {
        await supabaseAdmin.from("external_service_incidents").insert({
          service_name: inc.provider,
          status: inc.status,
          description: inc.summary,
          impact_assessment: inc.impact,
          source_url: inc.url,
          started_at: inc.updated_at || now,
          last_update_at: now
        } as never);
        
        await notifyExternalIncident(inc, "started");
      } else if (active.status !== inc.status) {
        await supabaseAdmin.from("external_service_incidents")
          .update({ 
            status: inc.status, 
            description: inc.summary, 
            last_update_at: now 
          } as never)
          .eq("id", active.id);
      }
    } else if (active) {
      await supabaseAdmin.from("external_service_incidents")
        .update({ 
          resolved_at: now, 
          last_update_at: now 
        } as never)
        .eq("id", active.id);
      
      await notifyExternalIncident(inc, "resolved");
    }
  }
}

async function notifyExternalIncident(inc: ExternalIncident, event: "started" | "resolved") {
  try {
    const { notifyAdmin, broadcastGlobalIncident } = await import("./admin-telegram.server");
    const statusLabels: Record<string, string> = {
      degraded: "🟡 Degradado",
      partial_outage: "🟠 Instabilidade parcial",
      major_outage: "🔴 Indisponível",
      maintenance: "⚙️ Manutenção",
      operational: "✅ Operacional",
    };

    const message = event === "started" 
      ? `🚨 <b>Incidente externo detectado</b>\n\n` +
        `Serviço: <b>${inc.provider}</b>\n` +
        `Status: ${statusLabels[inc.status] || inc.status}\n\n` +
        `⚠️ <b>Possível impacto:</b>\n${inc.impact}\n\n` +
        `Recomendação: Aguardar normalização antes de investigar servidores.`
      : `✅ <b>Serviço normalizado</b>\n\n` +
        `O serviço <b>${inc.provider}</b> voltou ao funcionamento normal.\n\n` +
        `Monitoramento DNS/IPTV estabilizado para esta fonte.`;

    // Sempre notifica o admin
    await notifyAdmin(message);

    // Broadcast para todos os usuários se for um incidente grave
    if (event === "started" && (inc.status === "major_outage" || inc.status === "partial_outage" || inc.provider === "Cloudflare")) {
      await broadcastGlobalIncident(message);
    } else if (event === "resolved") {
      // Opcional: Avisar todos quando normaliza
      await broadcastGlobalIncident(message);
    }
  } catch (e) {
    console.error("Erro ao notificar incidente externo:", e);
  }
}

export type RadarSnapshot = {
  generated_at: string;
  externalIncidents: ExternalIncident[];
  history: HistoricalIncident[];
};

async function getHistoricalIncidents(): Promise<HistoricalIncident[]> {
  const { data } = await supabaseAdmin
    .from("external_service_incidents")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(20);
  
  return (data ?? []).map(d => ({
    id: d.id,
    service_name: d.service_name,
    status: d.status,
    description: d.description || "Nenhuma descrição disponível",
    started_at: d.started_at,
    resolved_at: d.resolved_at,
    duration_minutes: d.resolved_at 
      ? Math.round((new Date(d.resolved_at).getTime() - new Date(d.started_at).getTime()) / 60000)
      : undefined
  }));
}

let snapshotCache: { at: number; data: RadarSnapshot } | null = null;
const CACHE_TTL_MS = 120_000;
let pendingSnapshot: Promise<RadarSnapshot> | null = null;

async function computeRadarSnapshot(): Promise<RadarSnapshot> {
  const incidents = await Promise.all(FEEDS.map((f) => fetchStatuspage(f.provider, f.url, f.impact)));
  const externalIncidents = incidents.filter((r): r is ExternalIncident => !!r);
  
  // Viewing the Radar must be read-only: previously, opening this screen
  // could broadcast incident alerts to every subscriber. Persistent incident
  // notifications belong to a separately controlled and deduplicated cron.
  const history = await getHistoricalIncidents();

  return {
    generated_at: new Date().toISOString(),
    externalIncidents,
    history,
  };
}

export async function getRadarSnapshotCached(): Promise<RadarSnapshot> {
  const now = Date.now();
  if (snapshotCache && now - snapshotCache.at < CACHE_TTL_MS) return snapshotCache.data;
  if (pendingSnapshot) return pendingSnapshot;
  pendingSnapshot = computeRadarSnapshot()
    .then(data => {
      snapshotCache = { at: Date.now(), data };
      return data;
    })
    .catch(error => {
      if (snapshotCache && Date.now() - snapshotCache.at < 10 * 60_000) return snapshotCache.data;
      throw error;
    })
    .finally(() => { pendingSnapshot = null; });
  return pendingSnapshot;
}