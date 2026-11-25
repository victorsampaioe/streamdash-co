import {createFileRoute} from "@tanstack/react-router";
import OperationsCenter from "@/lib/backend/selected/operations";
export const Route = createFileRoute("/_authenticated/app/central")({
  component: OperationsCenter,
  head: () => ({ meta: [{ title: "Central Inteligente | Stream Monitor" }] }),
});
