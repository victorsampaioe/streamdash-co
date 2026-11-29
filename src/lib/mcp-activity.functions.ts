import { createServerFn } from "@tanstack/react-start";
import { requireActiveSubscription } from "@/lib/subscription-guard";

type Activity = { id: string; tool: string; outcome: string; detail: string | null; client_id: string | null; created_at: string };

// Legacy data adapter on the server only; replace with the Cloudflare activity store
// when the native MCP history has been migrated and tenant parity verified.
export const getMyMcpActivity = createServerFn({ method: "GET" })
  .middleware([requireActiveSubscription])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any)
      .from("mcp_activity_log")
      .select("id, tool, outcome, detail, client_id, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Não foi possível consultar o histórico de atividades.");
    return (data ?? []) as Activity[];
  });
