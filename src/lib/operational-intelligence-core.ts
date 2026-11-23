/**
 * Stream Monitor — intelligence helpers.
 * This module makes no outbound calls and does not generate ungrounded outage claims.
 */
export type ObservedServer = {
  id: string; name: string; host: string | null;
  current_status: string | null; dns_status: string | null;
  ssl_days_remaining: number | null;
  last_checked_at: string | null; monitoring_paused: boolean | null;
};
export type ObservedIncident = {
  id: string; server_id: string; started_at: string; ended_at: string | null;
  incident_type: string | null; reason: string | null;
};
export type SupplierSummary = {
  id: string; name: string; label: string;
  indicator: string; updatedAt: string | null;
  incidents: Array<{ title: string; status: string; updatedAt: string | null }>;
  checkedAt: string; available: boolean; pageUrl: string;
};
export const SUPPLIERS = [
  { id: "cloudflare", name: "Cloudflare", api: "https://www.cloudflarestatus.com/api/v2/summary.json", page: "https://www.cloudflarestatus.com/" },
  { id: "mercadopago", name: "Mercado Pago", api: "https://status.mercadopago.com/api/v2/summary.json", page: "https://status.mercadopago.com/" },
  { id: "github", name: "GitHub", api: "https://www.githubstatus.com/api/v2/summary.json", page: "https://www.githubstatus.com/" },
] as const;

export function safeHeadline(value: unknown, max = 90): string {
  return String(value ?? "").replace(/[\r\n<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
export function extractHostname(raw: unknown): string | null {
  const input = String(raw ?? "").trim();
  if (!input || input.length > 260 || /[@#?\s]/.test(input)) return null;
  let host = input;
  try { host = new URL(input.includes("://") ? input : "https://" + input).hostname; }
  catch { return null; }
  const cleaned = host.toLowerCase().replace(/\.$/, "");
  if (cleaned.length > 253 || !/^[a-z0-9.-]+$/.test(cleaned) || cleaned.includes("..")
    || cleaned.split(".").some(x => !x || x.length > 63 || x.startsWith("-") || x.endsWith("-"))
    || /^\d+\.\d+\.\d+\.\d+$/.test(cleaned) || cleaned === "localhost"
    || !cleaned.includes(".")) return null;
  return cleaned;
}
export function registrationDomain(host: string): string {
  const parts = host.split(".");
  if (parts.length <= 2) return host;
  const twoLabelSuffixes = new Set(["com.br", "net.br", "org.br", "gov.br", "edu.br", "co.uk", "org.uk", "com.au", "net.au"]);
  const suffix = parts.slice(-2).join(".");
  return parts.slice(-(twoLabelSuffixes.has(suffix) ? 3 : 2)).join(".");
}
export function parseDomainExpiry(events: unknown): string | null {
  if (!Array.isArray(events)) return null;
  const exp = events.find((x) => x && typeof x === "object" &&
    ["expiration", "expiry"].includes(String((x as {eventAction?:unknown}).eventAction || "").toLowerCase()));
  const v = (exp as {eventDate?:unknown} | undefined)?.eventDate;
  return typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
}
export function domainExpiryLabel(expiration: string | null, now = Date.now()): string {
  if (!expiration) return "Data de vencimento indisponível no registro";
  const days = Math.ceil((Date.parse(expiration) - now) / 86400000);
  return days < 0 ? "Data de vencimento registrada já passou — conferir com o registrador"
    : days <= 30 ? `Vencimento em ${days} dia(s) — atenção` : `Vencimento em ${days} dia(s)`;
}
export function describeNetwork(servers: ObservedServer[], now = Date.now()) {
  const active = servers.filter(s => !s.monitoring_paused &&
    !!s.last_checked_at && Number.isFinite(Date.parse(s.last_checked_at)) &&
    now - Date.parse(s.last_checked_at) <= 20 * 60_000 &&
    now - Date.parse(s.last_checked_at) >= -60_000);
  const down = active.filter(s =>
    ["down", "offline"].includes(String(s.current_status || "")) ||
    s.dns_status === "offline");
  const warning = down.length >= 2;
  return {
    measuredServers: active.length, affectedServers: down.length,
    label: !active.length ? "Sem medições recentes"
      : warning ? "Falhas simultâneas na sua operação"
      : down.length ? "Falha isolada identificada" : "Sem falha simultânea detectada",
    explanation: warning
      ? "Há sinais de falha em mais de um servidor, mas isso não comprova interrupção BGP, falha mundial ou bloqueio de rede."
      : "O resumo usa somente verificações recentes do Stream Monitor; dados BGP externos ainda não estão licenciados.",
    independentBGPConfirmed: false,
  };
}
export function normalizeSupplier(payload: unknown, spec: typeof SUPPLIERS[number], now: string): SupplierSummary {
  const p = (payload && typeof payload === "object" ? payload : {}) as {
    status?: {indicator?:string;description?:string};
    incidents?: Array<{name?:string;status?:string;updated_at?:string}>;
  };
  const indicator = ["none", "minor", "major", "critical"].includes(p.status?.indicator || "")
    ? String(p.status?.indicator) : "unknown";
  return {
    id:spec.id,name:spec.name,indicator,
    label:indicator==="none" ? "Sem incidentes gerais declarados" :
      indicator==="unknown" ? "Status oficial indisponível" : "Fornecedor informa incidente",
    checkedAt:now,updatedAt:null,pageUrl:spec.page,
    incidents:(Array.isArray(p.incidents)?p.incidents:[]).filter(x=>x && x.status!=="resolved")
      .slice(0,3).map(x=>({title:safeHeadline(x.name,110),status:safeHeadline(x.status,35),
        updatedAt:typeof x.updated_at==="string"&&Number.isFinite(Date.parse(x.updated_at))?x.updated_at:null})),
    available:indicator!=="unknown",
  };
}
export function draftCommunications(incident: ObservedIncident, serverName: string) {
  const name = safeHeadline(serverName,65) || "um dos serviços monitorados";
  const begun = Number.isFinite(Date.parse(incident.started_at))
    ? new Date(incident.started_at).toLocaleString("pt-BR", {timeZone:"America/Fortaleza"})
    : "horário não confirmado";
  const recovered=!!incident.ended_at&&Number.isFinite(Date.parse(incident.ended_at));
  const state=recovered ? "normalização" : "instabilidade";
  const fact=recovered
    ? `A instabilidade identificada em ${name} foi encerrada nas verificações disponíveis.`
    : `Nossas verificações identificaram uma instabilidade em ${name}.`;
  const caution=recovered
    ? "Continuaremos acompanhando a estabilidade do serviço."
    : "Estamos acompanhando as verificações. Ainda não há previsão confirmada de normalização.";
  const base=`⚠️ COMUNICADO — ${state.toUpperCase()}\n\n${fact}\nInício registrado: ${begun}.\n\n${caution}\n\nEquipe de atendimento`;
  return {
    whatsapp:base,
    telegram:`📡 STREAM MONITOR — AVISO\n\n${fact}\n${caution}\n\nConsulte o painel para acompanhar a situação.`,
    publicPage:`Atualização de serviço\n\n${fact}\n${caution}\nInformações baseadas nas verificações registradas.`,
    mode:"rascunho_sem_envio" as const,
  };
}
export function workflowStatus(incident: ObservedIncident) {
  return {
    detected:true, diagnosis:"Verificações registradas", recovered:!!incident.ended_at,
    communication:"aguardando_aprovacao" as const, automaticallySent:false,
  };
}
