import {createFileRoute} from "@tanstack/react-router";
import ResellerRadar from "@/lib/backend/selected/radar";
export const Route=createFileRoute("/_authenticated/app/radar-bloqueios")({
  component: ResellerRadar,
  head:()=>({meta:[
    {title:"Radar Inteligente DNS | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"}
  ]}),
});
