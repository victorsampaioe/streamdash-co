import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/app/inteligencia/$media/$id")({
  beforeLoad: () => { throw redirect({ to: "/app", replace: true }); },
});
