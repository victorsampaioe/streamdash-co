import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/blog/como-evitar-queda-iptv")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
