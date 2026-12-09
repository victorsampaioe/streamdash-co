import { createFileRoute } from "@tanstack/react-router";
import { WhatsAppProPanel } from "@/components/whatsapp-pro/whatsapp-pro-panel";

function WhatsAppProPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-5 pb-16">
      <WhatsAppProPanel />
    </main>
  );
}
export const Route = createFileRoute("/_authenticated/app/whatsapp-pro")({
  component: WhatsAppProPage,
  head: () => ({
    meta: [
      { title: "WhatsApp IA PRO | Stream Monitor" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});
