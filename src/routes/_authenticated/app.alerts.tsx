import {createFileRoute} from "@tanstack/react-router";
import AlertsPage from "@/lib/backend/selected/alerts";
export const Route = createFileRoute("/_authenticated/app/alerts")({
  component: AlertsPage,
});
