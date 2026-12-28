import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/revendedor-stream-monitor")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
