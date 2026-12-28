import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/es/monitoreo-dns")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
