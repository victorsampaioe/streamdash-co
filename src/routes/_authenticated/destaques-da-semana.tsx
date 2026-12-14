import {VitrineNavigation} from "@/components/vitrine/vitrine-navigation";
import {createFileRoute} from "@tanstack/react-router";
import {PromoEditor} from "@/components/admin/natal-promo-admin";
import {PremiumVitrineGate} from "@/components/vitrine/premium-vitrine-gate";

export const Route=createFileRoute("/_authenticated/destaques-da-semana")({
  ssr:false,
  component:()=> <PremiumVitrineGate><VitrineNavigation/><main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-6 sm:px-6"><PromoEditor model="weekly"/></main></PremiumVitrineGate>,
  head:()=>({meta:[
    {title:"Destaques da Semana | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"}
  ]})
});
