import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/blog")({
  beforeLoad: () => { throw redirect({ to: "/ativacao-de-aplicativos", replace: true }); },
});
