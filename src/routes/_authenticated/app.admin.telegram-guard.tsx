import {createFileRoute} from "@tanstack/react-router";
import Page from "@/lib/backend/selected/telegram-guard";
export const Route = createFileRoute("/_authenticated/app/admin/telegram-guard")({
  component: Page,
  head: () => ({
    meta: [
      { title: "Telegram Delivery Guard | Stream Monitor" },
      { name: "description", content: "Fila durável de reenvio de alertas Telegram com retry e dead letter." },
      { property: "og:title", content: "Telegram Delivery Guard | Stream Monitor" },
      { property: "og:description", content: "Status das entregas Telegram pendentes, enviadas e falhas definitivas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
