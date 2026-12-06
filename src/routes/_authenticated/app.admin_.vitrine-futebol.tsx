import {createFileRoute} from "@tanstack/react-router";
import {requireAdminRoute} from "@/lib/backend/selected/admin-route-guard";
import { VitrineFootballStudio } from "@/components/vitrine/vitrine-football-studio";

export const Route = createFileRoute("/_authenticated/app/admin_/vitrine-futebol")({
  ssr: false,
  beforeLoad: requireAdminRoute,
  head: () => ({
    meta: [
      { title: "Vitrine Futebol · Admin | Stream Monitor" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: () => <VitrineFootballStudio adminPreview/>,
});
