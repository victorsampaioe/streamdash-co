import {createFileRoute} from "@tanstack/react-router";
import {AnnualDnsOffer} from "@/components/annual-dns-offer";
function AnnualPage(){return <main className="mx-auto max-w-5xl space-y-5 pb-16"><AnnualDnsOffer/></main>;}
export const Route=createFileRoute("/_authenticated/app/ativacao-anual")({component:AnnualPage,head:()=>({meta:[{title:"Ativação Anual | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
