import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/en/iptv-monitoring")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
