import { createFileRoute, redirect } from "@tanstack/react-router";

// Retired Store: keep historical URLs usable without reviving old checkout.
export const Route = createFileRoute("/_authenticated/app/store")({
  beforeLoad: () => { throw redirect({ to: "/app", replace: true }); },
});
