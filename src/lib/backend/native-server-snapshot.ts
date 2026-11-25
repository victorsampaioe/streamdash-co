import { cloudflareApi, CloudflareApiError } from "./cloudflare-client";

export type NativeServerSnapshot = {
  server_id: string;
  name: string | null;
  host: string | null;
  current_status: string | null;
  dns_status: string | null;
  health_score: number | null;
};
type SnapshotPage = { ok: boolean; mode: string; servers: NativeServerSnapshot[] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Complete, tenant-scoped inventory from the existing Cloudflare D1 snapshot.
 * Do not claim real-time monitoring or infer fields that the migration does not yet export.
 */
export async function fetchNativeServerSnapshot(base: string, fetchImpl: typeof fetch = fetch): Promise<NativeServerSnapshot[]> {
  const rows: NativeServerSnapshot[] = [];
  let cursor = "";
  for (let page = 0; page < 200; page++) {
    const path = "/v1/servers?limit=50" + (cursor ? "&after=" + cursor : "");
    const result = await cloudflareApi<SnapshotPage>(base, path, {}, fetchImpl);
    if (result.ok !== true || result.mode !== "STAGING_READ_ONLY" || !Array.isArray(result.servers) || result.servers.length > 50)
      throw new CloudflareApiError(502, "invalid_inventory_snapshot");
    for (const row of result.servers) {
      if (!row || typeof row.server_id !== "string" || !UUID.test(row.server_id) || row.server_id <= cursor ||
          [row.name,row.host,row.current_status,row.dns_status].some(v=>v!==null&&typeof v!=="string") ||
          (row.health_score!==null && (typeof row.health_score!=="number" || !Number.isFinite(row.health_score))))
        throw new CloudflareApiError(502, "invalid_inventory_snapshot");
      cursor = row.server_id;
      rows.push(row);
    }
    if (result.servers.length < 50) return rows;
  }
  throw new CloudflareApiError(502, "inventory_limit_exceeded");
}
