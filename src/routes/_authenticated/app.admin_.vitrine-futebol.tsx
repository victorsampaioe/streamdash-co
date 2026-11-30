import { createFileRoute, redirect } from "@tanstack/react-router";
import {getAdminRadarAccess} from "@/lib/backend/selected/admin-radar";
import { VitrineFootballStudio } from "@/components/vitrine/vitrine-football-studio";

export const Route = createFileRoute("/_authenticated/app/admin_/vitrine-futebol")({
  ssr: false,
  beforeLoad: async () => {
    const access=await getAdminRadarAccess();
    if(access==="anonymous")throw redirect({to:"/auth"});
    if(access!=="allowed")throw redirect({to:"/app"});
  },
  head: () => ({
    meta: [
      { title: "Vitrine IA Futebol · Admin | Stream Monitor" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: VitrineFootballStudio,
});
