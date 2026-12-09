import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const itemSchema = z.object({
  server_id: z.string().uuid(),
  region_code: z.string().min(1).max(64),
  status: z.enum(["up", "down", "degraded", "unknown", "pending"]),
  http_status: z.number().int().nullable().optional(),
  latency_ms: z.number().int().nonnegative().max(120_000).nullable().optional(),
  error: z.string().max(500).nullable().optional(),
  details: z.record(z.any()).optional(),
  source: z.string().max(32).optional(),
});

// Aceita 1 report (formato antigo) ou um lote { reports: [...] } (novo worker).
const payloadSchema = z.union([
  itemSchema.transform((r) => [r]),
  z.object({ reports: z.array(itemSchema).min(1).max(200) }).transform((b) => b.reports),
]);


export const Route = createFileRoute("/api/public/regions/report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Reject oversized signed payloads before parsing or expensive DB work.
        const length = Number(request.headers.get("content-length") || 0);
        if (length > 160_000) return new Response("Payload too large", { status: 413 });
        const raw = await request.text();
        if (raw.length > 160_000) return new Response("Payload too large", { status: 413 });
        const sig = request.headers.get("x-signature");
        const agentId = request.headers.get("x-agent-id");
        const { verifyRegionSignature } = await import("@/lib/region-auth.server");
        const { authenticateAgent, touchAgent } = await import("@/lib/region-agent.server");
        const agent = agentId ? await authenticateAgent(agentId, raw, sig) : null;
        const { verifyCloudflareEdgeSignature } = await import("@/lib/region-cloudflare-auth.server");
        const cfEdge = await verifyCloudflareEdgeSignature(raw, request.headers.get("x-cf-signature"));
        if (!agent && !cfEdge && !verifyRegionSignature(raw, sig)) {
          return new Response("Forbidden", { status: 403 });
        }


        let items: z.infer<typeof itemSchema>[];
        try { items = payloadSchema.parse(JSON.parse(raw)); }
        catch (e: any) { return new Response(`Invalid payload: ${e?.message ?? "error"}`, { status: 400 }); }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const codes = [...new Set(items.map((i) => i.region_code))];
        const { data: regions } = await supabaseAdmin
          .from("check_regions").select("code, name, city, flag").in("code", codes);
        const regionMap = new Map((regions ?? []).map((r) => [r.code, r]));
        if (codes.some((c) => !regionMap.has(c))) {
          return new Response("Unknown region_code", { status: 400 });
        }
        if ((agent && codes.some((c) => c !== agent.region_code)) ||
            (cfEdge && codes.some((c) => c !== "cf-edge"))) {
          return new Response("Region not allowed for this agent", { status: 403 });
        }

        // Descarta relatórios de servidores cujo dono está expirado/sem créditos.
        {
          const ids = [...new Set(items.map((i) => i.server_id))];
          const { data: owners } = await supabaseAdmin
            .from("servers").select("id, owner_id").in("id", ids);
          const { getActiveOwnerIds } = await import("@/lib/service-status.server");
          const activeOwners = await getActiveOwnerIds((owners ?? []).map((o) => o.owner_id));
          const allowedServers = new Set(
            (owners ?? []).filter((o) => activeOwners.has(o.owner_id)).map((o) => o.id),
          );
          items = items.filter((i) => allowedServers.has(i.server_id));
          if (!items.length) {
            return Response.json({ ok: true, inserted: 0, paused: ids.length });
          }
        }

        // A server that answered recently and now times out is down, not
        // "inconclusive": otherwise reconcile_cf_http() never sees three
        // failures and no incident/alert is opened (Aura outage, 08/12).
        // Servers that never answer the edge stay "unknown". If a large share
        // of the batch times out at once, the probe itself is suspect.
        if (cfEdge || codes.every((c) => c === "cf-edge")) {
          const { promoteEdgeTimeouts } = await import("@/lib/edge-timeout-verdict");
          const ids = [...new Set(items.filter((i) => i.status === "unknown").map((i) => i.server_id))];
          if (ids.length) {
            const { data: recent } = await supabaseAdmin
              .from("servers").select("id, last_success_at").in("id", ids);
            items = promoteEdgeTimeouts(items, new Map((recent ?? []).map((r) => [r.id, r.last_success_at])), Date.now());
          }
        }

        // Previous status per (server, region) to detect transitions.
        const serverIds = [...new Set(items.map((i) => i.server_id))];
        const { data: prevRows } = await supabaseAdmin
          .from("region_checks")
          .select("server_id, region_code, status, checked_at")
          .in("server_id", serverIds)
          .in("region_code", codes)
          .order("checked_at", { ascending: false })
          .limit(2000);
        const prevMap = new Map<string, string>();
        for (const r of prevRows ?? []) {
          const k = `${r.server_id}|${r.region_code}`;
          if (!prevMap.has(k)) prevMap.set(k, r.status);
        }

        const { error } = await (supabaseAdmin as any).from("region_checks").insert(
          items.map((i) => ({
            server_id: i.server_id,
            region_code: i.region_code,
            status: i.status,
            http_status: i.http_status ?? null,
            latency_ms: i.latency_ms ?? null,
            error: i.error ?? null,
            details: i.details ?? {},
            source: cfEdge ? "worker" : agent ? "vps" : (i.source ?? "worker"),
          })),
        );
        if (error) return new Response(`DB error: ${error.message}`, { status: 500 });

        // The Cloudflare HTTP observer must never send directly from a raw
        // regional transition. A lone failed edge probe is not an outage.
        // maintenance.reconcile_cf_http() confirms repeated failures/recoveries,
        // opens/closes incidents, and the existing cron/check retry pipeline
        // sends only undelivered incident messages per Telegram destination.
        // Legacy non-Cloudflare regions retain their own consensus path.
        if (!cfEdge) for (const i of items) {
          const prevStatus = prevMap.get(`${i.server_id}|${i.region_code}`) ?? null;
          const goingDown = i.status === "down" && prevStatus !== "down";
          const stillDown = i.status === "down" && prevStatus === "down";
          const recovering = i.status === "up" && prevStatus === "down";
          // Também reprocessa "down" contínuo para retentar canais Telegram
          // que não confirmaram a entrega na primeira transição.
          if (!goingDown && !recovering && !stillDown) continue;
          // Consenso: nunca alertar queda com apenas 1 região falhando,
          // e só confirmar recuperação quando o consenso voltar a "up".
          const { data: consensus } = await (supabaseAdmin as any)
            .rpc("region_consensus", { _server_id: i.server_id, _window_minutes: 15 });
          if ((goingDown || stillDown) && consensus?.verdict !== "down") continue;
          if (recovering && consensus?.verdict !== "up") continue;
          try {
            const region = regionMap.get(i.region_code)!;
            const { sendRegionAlert } = await import("@/lib/monitoring.server");
            await sendRegionAlert({
              serverId: i.server_id,
              region: { code: region.code, name: region.name, city: region.city, flag: region.flag },
              event: goingDown || stillDown ? "down" : "up",
              latencyMs: i.latency_ms ?? null,
              error: i.error ?? null,
            });
          } catch (error) {
            console.error("[regions/report] Alert delivery failed", { serverId: i.server_id, reason: error instanceof Error ? error.name : "unknown" });
          }
        }

        if (agent) { try { await touchAgent(agent.id, items.length); } catch { /* noop */ } }
        if (cfEdge) {
          const { data: cloudAgent } = await supabaseAdmin.from("region_agents")
            .select("id").eq("region_code", "cf-edge").eq("enabled", true).maybeSingle();
          if (cloudAgent) await touchAgent(cloudAgent.id, items.length);
        }

        return Response.json({ ok: true, inserted: items.length });
      },
    },
  },
});
