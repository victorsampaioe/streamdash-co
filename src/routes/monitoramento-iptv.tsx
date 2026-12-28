import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/monitoramento-iptv")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
