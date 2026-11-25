import {createFileRoute} from "@tanstack/react-router";
import Page,{requireAdmin} from "@/lib/backend/selected/activation-admin";
export const Route=createFileRoute("/_authenticated/app/admin_/ativacoes")({beforeLoad:requireAdmin,component:Page,head:()=>({meta:[{title:"Admin | Preços de Ativação | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
