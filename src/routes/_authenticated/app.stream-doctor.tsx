import { createFileRoute, redirect } from "@tanstack/react-router";

/** Module retired from the UI; past incident data stays intact. */
export const Route = createFileRoute("/_authenticated/app/stream-doctor")({
  beforeLoad: () => { throw redirect({to:"/app/diagnostico",replace:true}); },
});
