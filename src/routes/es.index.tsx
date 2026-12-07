import { createFileRoute } from "@tanstack/react-router";
import { LocalizedHome } from "@/components/i18n/localized-home";
import { HOME, localizedHead } from "@/lib/i18n/public-pages";

export const Route = createFileRoute("/es/")({
  head: () => localizedHead("home", "es", HOME.es.title, HOME.es.description),
  component: () => <LocalizedHome locale="es" />,
});
