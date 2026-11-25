import {createFileRoute} from "@tanstack/react-router";
import ResellerDashboard from "@/lib/backend/selected/reseller";
export const Route = createFileRoute("/_authenticated/app/reseller")({
  head: () => ({
    meta: [
      { title: "Painel do Revendedor — StreamMonitor" },
      { name: "description", content: "Gerencie sua rede, compre créditos e crie sub-revendedores." },
    ],
  }),
  component: ResellerDashboard,
});
