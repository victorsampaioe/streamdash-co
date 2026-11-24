/**
 * Estado de acesso pelo DNS, independente da disponibilidade do serviço IPTV.
 *
 * Um resolvedor isolado pode devolver um IP antigo mesmo quando a maior
 * parte das redes não consegue resolver o domínio. Por isso 1/5 resultados
 * positivos não deve esconder uma falha grave, mas uma única amostra também
 * não é evidência suficiente de indisponibilidade confirmada.
 */
export type DnsAvailability = "online" | "unstable" | "offline";
export type DnsProbeSummary = {
  successCount: number;
  resolverCount: number;
  reportStatus: "ok" | "degraded" | "down";
  previousFailureCount: number;
  previousStatus?: string | null;
};
export function classifyDnsAvailability(input: DnsProbeSummary): {
  status: DnsAvailability;
  failureCount: number;
  severeFailure: boolean;
  reason: string;
} {
  const total = Math.max(0, input.resolverCount);
  const successes = Math.min(total, Math.max(0, input.successCount));
  // Exigir ao menos três fontes para classificar 1 resposta positiva como
  // falha grave; sem fontes suficientes tratar a situação como incerta.
  const severeFailure = total >= 3 ? successes <= 1 : total > 0 && successes === 0;
  const failures = severeFailure ? Math.max(0, input.previousFailureCount) + 1 : 0;
  const offline = severeFailure && (failures >= 2 || input.previousStatus === "offline");
  const status: DnsAvailability = offline ? "offline"
    : severeFailure || successes < total || input.reportStatus !== "ok" || total === 0
      ? "unstable" : "online";
  const reason = offline ? successes === 0
    ? "Nenhum resolvedor confirmou o domínio após verificações consecutivas."
    : "Apenas um resolvedor confirmou o domínio; falha grave repetida."
    : severeFailure ? "Falha grave de resolução, aguardando confirmação."
    : status === "unstable" ? "Resolução parcial ou sinais de instabilidade."
    : "Domínio resolvendo normalmente.";
  return { status, failureCount: failures, severeFailure, reason };
}

export type AccessStatus = "up" | "degraded" | "down" | "unknown";
export type DnsDisplayState = "paused" | "disabled" | "stale" | "online" | "offline" | "unstable" | "unknown";
export const DNS_STALE_AFTER_MS = 10 * 60_000;

/** The last stored DNS state is historical, not evidence of current reachability. */
export function isDnsCheckStale(s: {last_dns_check_at?: string | null}): boolean {
  if (!("last_dns_check_at" in s)) return false;
  const stamp = s.last_dns_check_at ? Date.parse(s.last_dns_check_at) : NaN;
  return !Number.isFinite(stamp) || Date.now() - stamp > DNS_STALE_AFTER_MS;
}
export function dnsDisplayState(s: {
  dns_enabled?: boolean | null; dns_status?: string | null;
  monitoring_paused?: boolean | null; last_dns_check_at?: string | null;
}): DnsDisplayState {
  if (s.monitoring_paused) return "paused";
  if (s.dns_enabled === false) return "disabled";
  if (isDnsCheckStale(s)) return "stale";
  return s.dns_status === "online" || s.dns_status === "offline" || s.dns_status === "unstable"
    ? s.dns_status : "unknown";
}
/** Nenhum status HTTP antigo pode continuar sendo mostrado como "online".
 * A função só aplica o controle quando a data foi incluída na consulta; assim
 * outros consumidores antigos (apenas DNS) mantêm sua semântica atual. */
export const HTTP_STALE_AFTER_MS = 15 * 60_000;
export function isHttpCheckStale(s: {last_checked_at?: string | null}): boolean {
  if (!("last_checked_at" in s)) return false;
  const stamp=s.last_checked_at ? Date.parse(s.last_checked_at) : NaN;
  return !Number.isFinite(stamp) || Date.now()-stamp>HTTP_STALE_AFTER_MS;
}

export function effectiveAccessStatus(s: {
  dns_enabled?: boolean | null;
  dns_status?: string | null;
  current_status?: string | null;
  monitoring_paused?: boolean | null;
  last_checked_at?: string | null;
  last_dns_check_at?: string | null;
}): AccessStatus {
  if (s.monitoring_paused || isHttpCheckStale(s)) return "unknown";
  if (s.dns_enabled !== false && !isDnsCheckStale(s) && s.dns_status === "offline") return "down";
  if (s.current_status === "down") return "down";
  if (s.dns_enabled !== false && !isDnsCheckStale(s) && s.dns_status === "unstable") return "degraded";
  if (s.current_status === "up" || s.current_status === "degraded") return s.current_status;
  return "unknown";
}

export function accessStatusLabel(s: {
  dns_enabled?: boolean | null;
  dns_status?: string | null;
  current_status?: string | null;
  monitoring_paused?: boolean | null;
  last_checked_at?: string | null;
  last_dns_check_at?: string | null;
}): string {
  if (s.monitoring_paused) return "Monitoramento pausado";
  if (isHttpCheckStale(s)) return "Verificação HTTP atrasada — disponibilidade não confirmada";
  if (s.dns_enabled !== false && isDnsCheckStale(s))
    return s.current_status === "up" ? "HTTP respondendo · DNS sem checagem recente" : "DNS sem checagem recente";
  if (s.dns_enabled !== false && s.dns_status === "offline") return "DNS OFFLINE — acesso pelo domínio indisponível";
  if (s.current_status === "down") return "Servidor OFFLINE confirmado";
  if (s.dns_enabled !== false && s.dns_status === "unstable") return "DNS instável — verificando";
  return s.current_status === "up" ? "HTTP respondendo (IPTV não confirmado)" : s.current_status === "degraded" ? "Serviço degradado" : "Aguardando verificação";
}

/**
 * HTTP 200 or DNS success is not proof that clients can authenticate or play
 * channels. No absence of tests may be interpreted as a confirmed outage.
 * This is intentionally informational and does not trigger Telegram alerts.
 */
export function iptvServiceEvidence(s: {
  current_status?: string | null;
  monitoring_paused?: boolean | null;
  last_checked_at?: string | null;
  iptv_mode?: string | null;
  iptv_detected?: string | null;
  last_iptv_sync_at?: string | null;
  iptv_interval_minutes?: number | null;
}, now = Date.now()): {label: string; detail: string; verified: boolean} | null {
  if (s.monitoring_paused || s.current_status === "down") return null;
  if (s.current_status !== "up" && s.current_status !== "degraded") return null;
  if (isHttpCheckStale(s)) return {
    label: "Serviço IPTV não confirmado",
    detail: "Não há checagem HTTP recente, nem prova de reprodução.",
    verified: false,
  };
  const detected = ["xtream","m3u","both"].includes(s.iptv_detected ?? "");
  const lastSync = s.last_iptv_sync_at ? Date.parse(s.last_iptv_sync_at) : NaN;
  const configuredMinutes = s.iptv_interval_minutes ?? 30;
  const ageLimitMs = Math.max(60, Math.min(180, configuredMinutes*3))*60_000;
  if (!detected || !Number.isFinite(lastSync)) return {
    label: "IPTV não verificado",
    detail: "DNS e HTTP respondem, mas não houve comprovação recente de login e reprodução.",
    verified: false,
  };
  if (lastSync > now + 60_000 || now - lastSync > ageLimitMs) return {
    label: "IPTV sem verificação recente",
    detail: "A última análise da API está antiga. HTTP 200 não garante que os canais funcionem.",
    verified: false,
  };
  return {
    label: "Reprodução não confirmada",
    detail: "A API foi analisada recentemente, mas não há teste recente de reprodução confirmado nesta listagem.",
    verified: false,
  };
}
