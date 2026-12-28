import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/regions/targets")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { verifyRegionSignature } = await import("@/lib/region-auth.server");
        const sig = request.headers.get("x-signature");
        const agentId = request.headers.get("x-agent-id");
        const { authenticateAgent } = await import("@/lib/region-agent.server");
        const agent = agentId ? await authenticateAgent(agentId, "targets", sig) : null;
        const { verifyCloudflareEdgeSignature } = await import("@/lib/region-cloudflare-auth.server");
        const cfEdge = await verifyCloudflareEdgeSignature("targets", request.headers.get("x-cf-signature"));
        if (!agent && !cfEdge && !verifyRegionSignature("targets", sig)) {
          return new Response("Forbidden", { status: 403 });
        }

        return Response.json({region:cfEdge?"cf-edge":(agent?.region_code??null),targets:[],count:0},{headers:{"cache-control":"no-store"}});
      },
    },
  },
});
