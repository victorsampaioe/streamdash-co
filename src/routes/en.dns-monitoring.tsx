import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/en/dns-monitoring")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
