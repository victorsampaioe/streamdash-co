import {createFileRoute} from "@tanstack/react-router";
import Page from "@/lib/backend/selected/activations";
export const Route=createFileRoute("/_authenticated/app/ativacao-aplicativos")({validateSearch:(search:Record<string,unknown>):{app?:string}=>typeof search.app==="string"?{app:search.app.slice(0,160)}:{},component:Page,head:()=>({meta:[{title:"Ativação de Aplicativos | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
