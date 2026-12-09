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
/** Above this many timeouts in one batch, and this share of it, distrust the probe. */
export const MASS_TIMEOUT_MIN = 20;
export const MASS_TIMEOUT_SHARE = 0.4;

type Item = { server_id: string; status: string; error?: string | null };

export function promoteEdgeTimeouts<T extends Item>(
  items: T[],
  lastSuccess: Map<string, string | null>,
  now: number,
): T[] {
  const isTimeout = (i: T) => i.status === "unknown" && !!i.error && EDGE_TIMEOUT_ERRORS.has(i.error);
  const timeouts = items.filter(isTimeout).length;
  if (timeouts >= MASS_TIMEOUT_MIN && timeouts / items.length > MASS_TIMEOUT_SHARE) return items;
  return items.map((i) => {
    if (!isTimeout(i)) return i;
    const at = parseDbTimestamp(lastSuccess.get(i.server_id) ?? null);
    return Number.isFinite(at) && now - at <= RECENT_SUCCESS_MS ? { ...i, status: "down" } : i;
  });
}
