import { backendConfig } from "@/lib/backend/mode";
import { cloudflareApi } from "@/lib/backend/cloudflare-client";
type R = { ok: boolean; mode: string; iptv: unknown[]; stability: unknown[] };
async function load(): Promise<R> {
  if (!backendConfig.apiBase) throw new Error("Backend unavailable");
  const r = await cloudflareApi<R>(backendConfig.apiBase, "/v1/ranking");
  if (r.ok !== true || r.mode !== "STAGING_READ_ONLY" || !Array.isArray(r.iptv) || !Array.isArray(r.stability)) throw new Error("Ranking unavailable");
  return r;
}
export const fetchIptvRanking = async () => (await load()).iptv.slice(0, 100);
export const fetchStabilityRanking = async () => (await load()).stability.slice(0, 10);
