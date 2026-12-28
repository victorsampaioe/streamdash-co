import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/app/memoria")({
  beforeLoad: () => { throw redirect({ to: "/app", replace: true }); },
});
