import { createFileRoute } from "@tanstack/react-router";
import { LocalizedInfoPage } from "@/components/i18n/localized-info-page";
import { INFO_PAGES, localizedHead } from "@/lib/i18n/public-pages";

const copy = INFO_PAGES.resellers.en;

export const Route = createFileRoute("/en/resellers")({
  head: () => localizedHead("resellers", "en", copy.title, copy.description),
  component: () => <LocalizedInfoPage page="resellers" locale="en" />,
});
