import { createFileRoute } from "@tanstack/react-router";
import { requireAdmin } from "@/lib/backend/selected/activation-admin";
import WhatsAppProAdmin from "@/components/admin/whatsapp-pro-admin";

export const Route = createFileRoute("/_authenticated/app/admin_/whatsapp-pro")({
  beforeLoad: requireAdmin,
  component: WhatsAppProAdmin,
  head: () => ({
    meta: [
      { title: "Admin | WhatsApp IA PRO | Stream Monitor" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});
