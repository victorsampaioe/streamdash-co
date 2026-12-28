import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/es/monitoreo-iptv")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
