import {createFileRoute} from "@tanstack/react-router";
import AiIntegrationPage from "@/lib/backend/selected/mcp-integration";
export const Route = createFileRoute("/_authenticated/app/ai-integration")({
  head: () => ({
    meta: [
      { title: "Integração com IA — Stream Monitor" },
      { name: "description", content: "Conecte sua conta Stream Monitor ao ChatGPT e Claude via MCP." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AiIntegrationPage,
});

