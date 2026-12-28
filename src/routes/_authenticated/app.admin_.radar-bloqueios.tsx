import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/app/admin_/radar-bloqueios")({
  beforeLoad: () => { throw redirect({ to: "/app/admin", replace: true }); },
});
