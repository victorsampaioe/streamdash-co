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

        // Admin-only receipts (the worker sends them to the admin's own number).
        const adminPayments: unknown[] = [];
        const adminWallet: unknown[] = [];
        if (req.admin) {
          const { markRenewals, telegramHtmlToWhatsapp } = await import("@/lib/whatsapp-feed");
          const { data: paid, error } = await db.from("payments")
            .select("id,user_id,plan,amount_cents,paid_at")
            .eq("status", "approved").gt("paid_at", req.since)
            .order("paid_at", { ascending: true }).limit(30);
          if (error) return new Response("DB error", { status: 500 });
          if (paid?.length) {
            const users = [...new Set(paid.map((p: any) => p.user_id))];
            const [{ data: history }, { data: profiles }, { data: subs }] = await Promise.all([
              db.from("payments").select("id,user_id,paid_at").eq("status", "approved").in("user_id", users).limit(2000),
              db.from("profiles").select("id,full_name,username,email").in("id", users),
              db.from("subscriptions").select("user_id,status,expires_at").in("user_id", users),
            ]);
            const renewal = markRenewals(paid, history ?? []);
            const prof = new Map((profiles ?? []).map((p: any) => [p.id, p]));
            const sub = new Map((subs ?? []).map((s: any) => [s.user_id, s]));
            for (const p of paid as any[]) {
              const u: any = prof.get(p.user_id) ?? {};
              const s: any = sub.get(p.user_id);
              adminPayments.push({ id: p.id, plan: p.plan, amount_cents: p.amount_cents, paid_at: p.paid_at,
                name: u.full_name || u.username || null, username: u.username || null, email: u.email || null,
                expires_at: s?.status === "active" ? s.expires_at : null, renewal: renewal.get(p.id) === true });
            }
          }
          const { data: wallet, error: walletError } = await db.from("telegram_outbox")
            .select("idempotency_key,text").eq("source", "admin_wallet_topup").gt("created_at", req.since)
            .order("created_at", { ascending: true }).limit(20);
          if (walletError) return new Response("DB error", { status: 500 });
          for (const w of wallet ?? []) adminWallet.push({ key: w.idempotency_key, text: telegramHtmlToWhatsapp(w.text) });
        }

        return Response.json({ now: new Date(now).toISOString(), incidents, expiring, activeArtOwners, adminPayments, adminWallet },
          { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
