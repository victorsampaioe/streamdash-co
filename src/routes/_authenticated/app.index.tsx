import {createFileRoute} from "@tanstack/react-router";
import Dashboard from "@/lib/backend/selected/dashboard";

export const Route = createFileRoute("/_authenticated/app/")({
  component: Dashboard,
});
