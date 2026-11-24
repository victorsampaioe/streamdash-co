import { createFileRoute } from "@tanstack/react-router";
import {
  decodeChangeCursor, decodeIdCursor, encodeChangeCursor, idsChecksum,
  importRecipientPublicKey, sealCredentialForRecipient, verifyExportSignature,
} from "@/lib/migration-export-envelope.server";

/**
 * Private incremental export for the Cloudflare migration (read-only, shadow).
 * Caller: the migration Worker, authorized by an ECDSA signature over
 * kind/resource/cursor with a 2-minute window. Production stays authoritative.
 * - changes:     keyset by (updated_at, id); explicit column allowlist, no secrets.
 * - ids:         keyset by id with page checksum, so deletions are detectable.
 * - credentials: IPTV credentials sealed per record for the Worker's RSA public
 *                key (MIGRATION_EXPORT_RECIPIENT_JWK). Never plaintext, never hashes.
 */
const PATH = "/api/public/migration/incremental-export";
const PAGE = 100;
const CREDENTIAL_PAGE = 50;
const HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};
const fail = (status: number, code: string) => Response.json({ ok: false, error: code }, { status, headers: HEADERS });

const CHANGES = {
  servers: "id,owner_id,name,host,category,current_status,dns_status,monitoring_paused,interval_seconds,failure_threshold,health_score,created_at,updated_at",
  subscriptions: "id,user_id,plan,status,started_at,expires_at,cancelled_at,updated_at",
  payments: "id,user_id,subscription_id,provider,provider_payment_id,status,amount_cents,paid_at,updated_at",
} as const;
const IDS = ["servers", "subscriptions", "payments", "profiles", "user_roles"] as const;
type Kind = "changes" | "ids" | "credentials";

function parse(url: URL) {
  const allowed = new Set(["kind", "resource", "cursor"]);
  for (const key of url.searchParams.keys()) if (!allowed.has(key) || url.searchParams.getAll(key).length !== 1) return null;
  const kind = url.searchParams.get("kind") as Kind | null;
  const resource = url.searchParams.get("resource") ?? "";
  const cursor = url.searchParams.get("cursor") ?? "";
  if (kind === "changes" && resource in CHANGES) return { kind, resource, cursor };
  if (kind === "ids" && (IDS as readonly string[]).includes(resource)) return { kind, resource, cursor };
  if (kind === "credentials" && resource === "servers") return { kind, resource, cursor };
  return null;
}

async function changes(resource: keyof typeof CHANGES, cursorText: string) {
  const cursor = decodeChangeCursor(cursorText);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Narrow multi-table accessor over an explicit allowlist; generic types do not cover it.
  let query = (supabaseAdmin as any).from(resource).select(CHANGES[resource])
    .order("updated_at", { ascending: true }).order("id", { ascending: true }).limit(PAGE);
  if (cursor) query = query.or(`updated_at.gt.${cursor.u},and(updated_at.eq.${cursor.u},id.gt.${cursor.i})`);
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Error("source_unavailable");
  const last = data.at(-1) as { updated_at: string; id: string } | undefined;
  return {
    records: data,
    next_cursor: last ? encodeChangeCursor({ u: last.updated_at, i: last.id }) : cursorText,
    has_more: data.length === PAGE,
  };
}

async function ids(resource: (typeof IDS)[number], cursorText: string) {
  const cursor = decodeIdCursor(cursorText);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let query = (supabaseAdmin as any).from(resource).select("id").order("id", { ascending: true }).limit(PAGE);
  if (cursor) query = query.gt("id", cursor);
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Error("source_unavailable");
  const list = data.map((row: { id: string }) => String(row.id));
  return { ids: list, checksum_sha256: await idsChecksum(list), next_cursor: list.at(-1) ?? cursorText, has_more: list.length === PAGE };
}

async function credentials(cursorText: string) {
  const recipient = await importRecipientPublicKey(process.env["MIGRATION_EXPORT_RECIPIENT_JWK"]);
  const cursor = decodeChangeCursor(cursorText);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { decryptSecret } = await import("@/lib/crypto.server");
  // One logic tree: repeated `or` parameters would be ambiguous in the REST layer.
  const present = "or(iptv_username.not.is.null,iptv_password.not.is.null)";
  const filter = cursor
    ? `and(${present},or(updated_at.gt.${cursor.u},and(updated_at.eq.${cursor.u},id.gt.${cursor.i})))`
    : `and(${present})`;
  const { data, error } = await supabaseAdmin.from("servers").select("id,updated_at,iptv_username,iptv_password")
    .or(filter)
    .order("updated_at", { ascending: true }).order("id", { ascending: true }).limit(CREDENTIAL_PAGE);
  if (error || !Array.isArray(data)) throw new Error("source_unavailable");
  const records = [];
  for (const row of data) {
    const username = await decryptSecret(row.iptv_username);
    const password = await decryptSecret(row.iptv_password);
    if (username === null && password === null) continue;
    records.push({ source_updated_at: row.updated_at, ...(await sealCredentialForRecipient(row.id, { username, password }, recipient)) });
  }
  const last = data.at(-1);
  return {
    records,
    next_cursor: last ? encodeChangeCursor({ u: last.updated_at, i: last.id }) : cursorText,
    has_more: data.length === CREDENTIAL_PAGE,
  };
}

export const Route = createFileRoute("/api/public/migration/incremental-export")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = parse(new URL(request.url));
        if (!params) return fail(400, "invalid_request");
        if (!(await verifyExportSignature(request.headers, { path: PATH, ...params }))) return fail(401, "unauthorized");
        try {
          const body = params.kind === "changes" ? await changes(params.resource as keyof typeof CHANGES, params.cursor)
            : params.kind === "ids" ? await ids(params.resource as (typeof IDS)[number], params.cursor)
            : await credentials(params.cursor);
          return Response.json({ ok: true, schema_version: 1, mode: "SHADOW_ONLY", kind: params.kind, resource: params.resource, source_time_ms: Date.now(), ...body }, { headers: HEADERS });
        } catch (error) {
          const code = error instanceof Error ? error.message : "";
          if (code === "invalid_cursor") return fail(400, "invalid_cursor");
          if (code === "recipient_not_configured" || code === "recipient_invalid") return fail(503, code);
          return fail(503, "source_unavailable");
        }
      },
    },
  },
});
