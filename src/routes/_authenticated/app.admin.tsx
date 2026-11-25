import {createFileRoute} from "@tanstack/react-router";
import AdminPage,{requireAdmin} from "@/lib/backend/selected/admin";
export const Route = createFileRoute("/_authenticated/app/admin")({
  beforeLoad:requireAdmin,
  head: () => ({
    meta: [
      { title: "Painel Admin — StreamMonitor" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});
