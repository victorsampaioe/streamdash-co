import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/blog/dns-iptv-nao-resolve")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
