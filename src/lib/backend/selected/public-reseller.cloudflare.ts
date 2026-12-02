import { backendConfig } from "@/lib/backend/mode";
import { cloudflareApi, CloudflareApiError } from "@/lib/backend/cloudflare-client";
// Cloudflare data source: published-only D1 snapshots served by the same-origin gateway.
const SLUG = /^[a-z0-9-]{1,64}$/;
type Snap = { ok: boolean; mode: string; page: unknown };
async function read(slug: string, kind: "status" | "help"): Promise<unknown> {
  if (!backendConfig.apiBase) throw new Error("Backend unavailable");
  if (!SLUG.test(slug)) return null;
  try {
    const r = await cloudflareApi<Snap>(backendConfig.apiBase, `/v1/public/reseller/${slug}/${kind}`);
    if (r.ok !== true || r.mode !== "STAGING_READ_ONLY") throw new Error("Snapshot unavailable");
    return r.page;
  } catch (e) {
    if (e instanceof CloudflareApiError && e.status === 404) return null;
    throw e;
  }
}
export const fetchResellerStatus = (slug: string) => read(slug, "status");
export const fetchResellerHelp = (slug: string) => read(slug, "help");
/** No native source for resolution memory yet: fail explicitly instead of inventing an empty answer. */
export async function fetchHelpResolutions(_s: string, _id: string, _k: string): Promise<unknown[]> {
  throw new Error("Histórico de soluções indisponível no backend Cloudflare");
}
