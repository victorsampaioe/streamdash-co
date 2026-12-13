import {createFileRoute} from "@tanstack/react-router";
import {MonthReferralPage} from "@/components/subscription/month-referral-page";
export const Route=createFileRoute("/_authenticated/app/indique-mes")({head:()=>({meta:[{title:"Indique e Ganhe 1 mês grátis — Stream Monitor"},{name:"robots",content:"noindex"}]}),component:MonthReferralPage});
