import {createFileRoute} from "@tanstack/react-router";
import ServersList from "@/lib/backend/selected/servers";

export const Route = createFileRoute("/_authenticated/app/servers/")({
  component: ServersList,
});
