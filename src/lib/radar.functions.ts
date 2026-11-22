import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type BrazilRegionSignal = {
  code: string;
  label: string;
  checkedAt: string | null;
  samples: number;
  responding: number;
  degraded: number;
  down: number;
  unknown: number;
  status: "normal" | "attention" | "down" | "insufficient";
};
const regionLabels: Record<string,string> = {
  "br-sp-vps": "São Paulo",
  "sa-east-1": "São Paulo (AWS)",
  "br-ce": "Ceará",
  "br-rj": "Rio de Janeiro",
  "br-mg": "Minas Gerais",
};
const recentWindow = 15 * 60_000;

export const getRadarSnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getRadarSnapshotCached } = await import("./radar.server");
    const services = await getRadarSnapshotCached();

    // Regional evidence must be a real, fresh Brazilian probe, belonging to
    // the authenticated account. Global Cloudflare edge != Brazil probe.
    let brazil: BrazilRegionSignal[] = [];
    let regionSourceError = false;
    try {
      const { data: owned, error: ownedError } = await context.supabase
        .from("servers").select("id").limit(500);
      if (ownedError) throw ownedError;
      const ids = (owned ?? []).map(x => x.id);
      if (ids.length) {
        const { data: recent, error } = await context.supabase
          .from("region_checks")
          .select("server_id,region_code,status,checked_at,source")
          .in("server_id", ids)
          .like("region_code", "br-%")
          .gte("checked_at", new Date(Date.now()-recentWindow).toISOString())
          .order("checked_at", { ascending: false })
          .limit(1500);
        if (error) throw error;
        const latestByLocationTarget = new Map<string, NonNullable<typeof recent>[number]>();
        for (const row of recent ?? []) {
          if (!row.server_id || !row.region_code || !row.checked_at) continue;
          const key = row.region_code + ":" + row.server_id;
          if (!latestByLocationTarget.has(key)) latestByLocationTarget.set(key, row);
        }
        const groups = new Map<string, BrazilRegionSignal>();
        for (const row of latestByLocationTarget.values()) {
          const key = row.region_code;
          let group = groups.get(key);
          if (!group) {
            group = { code:key,label:regionLabels[key] ?? key,checkedAt:null,
              samples:0,responding:0,degraded:0,down:0,unknown:0,status:"insufficient" };
            groups.set(key,group);
          }
          group.samples++;
          if (row.status === "up") group.responding++;
          else if (row.status === "degraded") group.degraded++;
          else if (row.status === "down") group.down++;
          else group.unknown++;
          if (!group.checkedAt || row.checked_at > group.checkedAt) group.checkedAt = row.checked_at;
        }
        brazil = [...groups.values()].map(g => ({
          ...g,
          // A single probe or target is never enough to claim a regional outage.
          status: g.samples < 3 || (g.responding+g.degraded+g.down) < 3 ? "insufficient"
            : g.down / g.samples >= 0.6 ? "down"
            : g.down + g.degraded > 0 ? "attention"
            : "normal",
        }));
      }
    } catch {
      regionSourceError = true; // Fail closed; never claim normal on missing evidence.
    }

    return { ...services, brazil, regionSourceError };
  });
