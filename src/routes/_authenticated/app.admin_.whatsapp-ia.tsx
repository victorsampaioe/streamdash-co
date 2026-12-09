import { createFileRoute } from "@tanstack/react-router";
import { requireAdmin } from "@/lib/backend/selected/activation-admin";
import WhatsAppAiAdmin from "@/components/admin/whatsapp-ai-admin";

export const Route = createFileRoute("/_authenticated/app/admin_/whatsapp-ia")({
  beforeLoad: requireAdmin,
  component: WhatsAppAiAdmin,
  head: () => ({ meta: [{ title: "Admin | WhatsApp IA | Stream Monitor" }, { name: "robots", content: "noindex,nofollow" }] }),
});
