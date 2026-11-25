import {createFileRoute} from "@tanstack/react-router";
import ServerDetail from "@/lib/backend/selected/server-detail";
export const Route = createFileRoute("/_authenticated/app/servers/$id")({
  component: ServerDetail,
});
