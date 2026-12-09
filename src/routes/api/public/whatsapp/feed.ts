import { createFileRoute } from "@tanstack/react-router";

/**
 * Signed feed for the WhatsApp worker (Cloudflare). Returns only what the
 * worker needs to word a message — server name/host and times — for owners
 * that opted in there. ECDSA P-256 signature checked against the public key
 * registered in app_settings.whatsapp_bridge_public_jwk; replay window 5 min.
 */
export const Route = createFileRoute("/api/public/whatsapp/feed")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 200_000) return new Response("Payload too large", { status: 413 });
        const { checkWhatsappBridgeSignature } = await import("@/lib/whatsapp-bridge-auth.server");
        const auth = await checkWhatsappBridgeSignature(raw, request.headers.get("x-wa-signature"));
        if (auth !== "ok") return new Response("wa_feed_forbidden:" + auth, { status: 403 });
        const { parseFeedRequest, expiringReminders } = await import("@/lib/whatsapp-feed");
        const now = Date.now();
        const req = parseFeedRequest(raw, now);
        if (!req) return new Response("Invalid payload", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;

        const incidents: unknown[] = [];
        if (req.alertOwners.length) {
          const { getActiveOwnerIds } = await import("@/lib/service-status.server");
          const active = await getActiveOwnerIds(req.alertOwners);
          const { data: rows, error } = await db.from("incidents")
            .select("id,server_id,started_at,ended_at")
            .eq("incident_type", "server")
            .or(`started_at.gt.${req.since},ended_at.gt.${req.since}`)
            .order("started_at", { ascending: true }).limit(500);
          if (error) return new Response("DB error", { status: 500 });
          const ids = [...new Set((rows ?? []).map((r: any) => r.server_id))];
          if (ids.length) {
            const { data: servers } = await db.from("servers")
              .select("id,name,host,owner_id,monitoring_paused").in("id", ids);
            const map = new Map((servers ?? []).map((s: any) => [s.id, s]));
            for (const r of rows ?? []) {
              const s: any = map.get(r.server_id);
              if (!s || s.monitoring_paused || !active.has(s.owner_id)) continue;
              incidents.push({ id: r.id, owner_id: s.owner_id, server_name: s.name, host: s.host,
                started_at: r.started_at, ended_at: r.ended_at });
            }
          }
        }

        let expiring: unknown[] = [];
        if (req.reminderOwners.length) {
          const subs: any[] = [];
          for (let k = 0; k < req.reminderOwners.length; k += 200) {
            const { data, error } = await db.from("subscriptions")
              .select("id,user_id,plan,status,expires_at").in("user_id", req.reminderOwners.slice(k, k + 200));
            if (error) return new Response("DB error", { status: 500 });
            subs.push(...(data ?? []));
          }
          expiring = expiringReminders(subs, now);
        }

        // Arts are a subscriber feature: the worker only renders for these.
        let activeArtOwners: string[] = [];
        if (req.artOwners.length) {
          const { getActiveOwnerIds } = await import("@/lib/service-status.server");
          activeArtOwners = [...(await getActiveOwnerIds(req.artOwners))];
        }

        return Response.json({ now: new Date(now).toISOString(), incidents, expiring, activeArtOwners },
          { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
