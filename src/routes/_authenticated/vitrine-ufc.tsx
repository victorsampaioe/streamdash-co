import {VitrineNavigation} from "@/components/vitrine/vitrine-navigation";
import { createFileRoute } from "@tanstack/react-router";
import { PremiumVitrineGate } from "@/components/vitrine/premium-vitrine-gate";
import { VitrineFootballStudio } from "@/components/vitrine/vitrine-football-studio";

export const Route = createFileRoute("/_authenticated/vitrine-ufc")({
  ssr: false,
  component: () => <PremiumVitrineGate><VitrineNavigation/><div className="min-h-screen bg-background text-foreground"><VitrineFootballStudio initialSport="ufc" /></div></PremiumVitrineGate>,
  head: () => ({ meta: [{title:"Vitrine UFC | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}] }),
});
