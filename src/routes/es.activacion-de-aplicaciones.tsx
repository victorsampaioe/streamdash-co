import { createFileRoute } from "@tanstack/react-router";
import { LocalizedInfoPage } from "@/components/i18n/localized-info-page";
import { INFO_PAGES, localizedHead } from "@/lib/i18n/public-pages";

const copy = INFO_PAGES.apps.es;

export const Route = createFileRoute("/es/activacion-de-aplicaciones")({
  head: () => localizedHead("apps", "es", copy.title, copy.description),
  component: () => <LocalizedInfoPage page="apps" locale="es" />,
});
