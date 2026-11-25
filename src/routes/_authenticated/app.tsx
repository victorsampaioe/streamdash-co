import { createFileRoute } from "@tanstack/react-router";
import AppOutletShell from "@/lib/backend/selected/app-layout";

export const Route = createFileRoute("/_authenticated/app")({
  component: AppOutletShell,
});
