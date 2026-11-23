import { createFileRoute } from "@tanstack/react-router";

/**
 * Read-only, signed source feed for the Cloudflare D1 migration pilot.
 * No password, session, IPTV credential, payment, or Telegram payload leaves this endpoint.
 * All data is metadata; production remains authoritative.
 */
const PUBLIC_KEY: JsonWebKey = {
  kty: "EC", crv: "P-256", key_ops: ["verify"], ext: true,
  x: "DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4",
  y: "GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0",
} as const;
const PATH = "/api/public/migration/shadow-profiles";
const PAGE_SIZE = 100;
const HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Access-Control-Allow-Origin": "null",
};
function failure(status: number, error: string) {
  return Response.json({ ok: false, error }, { status, headers: HEADERS });
}

async function authorized(request: Request, page: number): Promise<boolean> {
  const timestamp = request.headers.get("x-sm-migration-time") ?? "";
  const signature = request.headers.get("x-sm-migration-signature") ?? "";
  if (!/^\d{13}$/.test(timestamp) || !/^[a-fA-F0-9]{128}$/.test(signature)) return false;
  const time = Number(timestamp);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 120_000) return false;
  const text = ["streammonitor-shadow-profiles-v1", timestamp, "GET", PATH, String(page)].join("\n");
  try {
    const key = await crypto.subtle.importKey(
      "jwk", PUBLIC_KEY, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]
    );
    const bytes = Uint8Array.from(signature.match(/.{2}/g) ?? [], (hex) => parseInt(hex, 16));
    return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes, new TextEncoder().encode(text));
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/migration/shadow-profiles")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const raw = url.searchParams.get("page");
        if (url.searchParams.size !== 1 || raw === null || !/^(0|[1-9]\d{0,2})$/.test(raw)) {
          return failure(400, "invalid_page");
        }
        const page = Number(raw);
        if (page > 99) return failure(400, "page_limit");
        if (!await authorized(request, page)) return failure(401, "unauthorized");
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const start = page * PAGE_SIZE;
          const { data, error } = await supabaseAdmin.from("profiles")
            .select("id,username,email,full_name,parent_id,owner_account_id,credits,created_at")
            .order("id", { ascending: true })
            .range(start, start + PAGE_SIZE - 1);
          if (error || !data) return failure(503, "source_unavailable");
          const records = data.map((p) => ({
            user_id: p.id,
            username: p.username ?? null,
            email: p.email ?? null,
            display_name: p.full_name ?? null,
            parent_id: p.parent_id ?? null,
            owner_account_id: p.owner_account_id ?? null,
            credits: p.credits ?? 0,
            source_updated_at: p.created_at,
          }));
          return Response.json({
            ok: true, schema_version: 1, resource: "profiles", page,
            page_size: PAGE_SIZE, records, has_more: records.length === PAGE_SIZE,
            source_time_ms: Date.now(), mode: "SHADOW_ONLY",
          }, { headers: HEADERS });
        } catch {
          return failure(503, "source_unavailable");
        }
      },
    },
  },
});
