import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Diagnostic Memory was retired from the reseller interface.
 * Keep old bookmarks functional without deleting historical records.
 * The Diagnostics and Evidence screens remain available separately.
 */
export const Route = createFileRoute("/_authenticated/app/memoria")({
  beforeLoad: () => {
    throw redirect({ to: "/app", replace: true });
  },
});
