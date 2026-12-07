import { createFileRoute } from "@tanstack/react-router";
import { LocalizedInfoPage } from "@/components/i18n/localized-info-page";
import { INFO_PAGES, localizedHead } from "@/lib/i18n/public-pages";

const copy = INFO_PAGES.iptv.es;

export const Route = createFileRoute("/es/monitoreo-iptv")({
  head: () => localizedHead("iptv", "es", copy.title, copy.description),
  component: () => <LocalizedInfoPage page="iptv" locale="es" />,
});
