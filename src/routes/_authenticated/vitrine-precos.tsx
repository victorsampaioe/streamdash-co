import {createFileRoute} from "@tanstack/react-router";
import {PremiumVitrineGate} from "@/components/vitrine/premium-vitrine-gate";
import {PriceTableStudio} from "@/components/vitrine/price-table-studio";
export const Route=createFileRoute("/_authenticated/vitrine-precos")({ssr:false,component:()=> <PremiumVitrineGate><PriceTableStudio/></PremiumVitrineGate>,head:()=>({meta:[{title:"Vitrine Tabela de Preços | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});