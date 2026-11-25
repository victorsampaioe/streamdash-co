import {createFileRoute} from "@tanstack/react-router";
import Page from "@/lib/backend/selected/activations";
export const Route=createFileRoute("/_authenticated/app/ativacao-aplicativos")({component:Page,head:()=>({meta:[{title:"Ativação de Aplicativos | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
