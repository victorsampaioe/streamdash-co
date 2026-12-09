import { parseDbTimestamp } from "./first-month-offer";

/**
 * The Cloudflare edge probe reports connection timeouts as "unknown". That is
 * right for servers that never answer the edge (blocked or misconfigured), but
 * wrong for a server that was answering minutes ago: then a timeout is an
 * outage. maintenance.reconcile_cf_http() only opens an incident after three
 * consecutive "down" samples, so a single promoted timeout never alerts alone.
 */
export const EDGE_TIMEOUT_ERRORS = new Set(["Timeout de conexão", "Falha de conexão HTTP"]);
/** A success this recent means the server is reachable from the edge. */
export const RECENT_SUCCESS_MS = 24 * 60 * 60 * 1000;
/**
 * If most of a batch of servers that were healthy all time out together, the
 * probe's own network is suspect: keep them "unknown". Counted only among
 * recently healthy servers, so servers that never answer do not trip it.
 */
export const MASS_TIMEOUT_MIN = 10;
export const MASS_TIMEOUT_SHARE = 0.6;

type Item = { server_id: string; status: string; error?: string | null; details?: Record<string, unknown> };

export function promoteEdgeTimeouts<T extends Item>(
  items: T[],
  lastSuccess: Map<string, string | null>,
  now: number,
): T[] {
  const isTimeout = (i: T) => i.status === "unknown" && !!i.error && EDGE_TIMEOUT_ERRORS.has(i.error);
  const wasHealthy = (i: T) => {
    const at = parseDbTimestamp(lastSuccess.get(i.server_id) ?? null);
    return Number.isFinite(at) && now - at <= RECENT_SUCCESS_MS;
  };
  const eligible = items.filter((i) => isTimeout(i) && wasHealthy(i)).length;
  if (eligible >= MASS_TIMEOUT_MIN && eligible / items.length > MASS_TIMEOUT_SHARE) return items;
  return items.map((i) => isTimeout(i) && wasHealthy(i)
    ? { ...i, status: "down", details: { ...(i.details ?? {}), timeout_promoted: true } }
    : i);
}
