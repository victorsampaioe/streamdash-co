import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/app/diagnostico/")({
  beforeLoad: () => { throw redirect({ to: "/app", replace: true }); },
});
