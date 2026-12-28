import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/alertas-telegram")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
