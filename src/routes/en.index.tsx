import { createFileRoute } from "@tanstack/react-router";
import { LocalizedHome } from "@/components/i18n/localized-home";
import { HOME, localizedHead } from "@/lib/i18n/public-pages";

export const Route = createFileRoute("/en/")({
  head: () => localizedHead("home", "en", HOME.en.title, HOME.en.description),
  component: () => <LocalizedHome locale="en" />,
});
