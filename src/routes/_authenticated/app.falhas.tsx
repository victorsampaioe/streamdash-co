import {createFileRoute} from "@tanstack/react-router";
import HistoricalFailures from "@/lib/backend/selected/failures";
export const Route = createFileRoute("/_authenticated/app/falhas")({
  component: HistoricalFailures,
  head: () => ({ meta: [{ title: "Radar Histórico de Falhas | Stream Monitor" }] }),
});
