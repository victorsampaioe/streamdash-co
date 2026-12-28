import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/app/stream-doctor")({
  beforeLoad: () => { throw redirect({ to: "/app", replace: true }); },
});
