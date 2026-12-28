import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/blog/como-saber-se-servidor-iptv-caiu")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
