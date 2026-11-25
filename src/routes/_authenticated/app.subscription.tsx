import {createFileRoute} from "@tanstack/react-router";
import SubscriptionPage from "@/lib/backend/selected/subscription";

export const Route = createFileRoute("/_authenticated/app/subscription")({
  head: () => ({
    meta: [
      { title: "Minha Assinatura — StreamMonitor" },
      { name: "description", content: "Gerencie sua assinatura e renove seu plano StreamMonitor com PIX." },
      { property: "og:title", content: "Minha Assinatura — StreamMonitor" },
      { property: "og:description", content: "Gerencie sua assinatura e renove seu plano StreamMonitor com PIX." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SubscriptionPage,
});
