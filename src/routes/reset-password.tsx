import { createFileRoute } from "@tanstack/react-router";
import ResetPassword from "@/lib/backend/selected/reset-password";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Redefinir senha — StreamMonitor" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});
