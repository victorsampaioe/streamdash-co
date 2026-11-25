import {createFileRoute} from "@tanstack/react-router";
import TVPlusExpressStore from "@/lib/backend/selected/tvplus";
export const Route=createFileRoute("/_authenticated/app/tvplus-express")({
  component:TVPlusExpressStore,
  head:()=>({meta:[{title:"Códigos TV+ Express | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"}]})
});
