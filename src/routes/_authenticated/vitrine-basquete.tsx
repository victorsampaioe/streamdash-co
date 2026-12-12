import {VitrineNavigation} from "@/components/vitrine/vitrine-navigation";
import { createFileRoute } from "@tanstack/react-router";
import { PremiumVitrineGate } from "@/components/vitrine/premium-vitrine-gate";
import { VitrineFootballStudio } from "@/components/vitrine/vitrine-football-studio";

export const Route = createFileRoute("/_authenticated/vitrine-basquete")({
  ssr: false,
  component: () => <PremiumVitrineGate><VitrineNavigation/><div className="min-h-screen bg-background text-foreground"><VitrineFootballStudio initialSport="basketball" /></div></PremiumVitrineGate>,
  head: () => ({ meta: [{title:"Vitrine Basquete | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}] }),
});
