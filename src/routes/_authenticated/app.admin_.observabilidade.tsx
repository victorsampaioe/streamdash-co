import {createFileRoute} from "@tanstack/react-router";
import Page,{requireAdmin} from "@/lib/backend/selected/observability";
export const Route=createFileRoute("/_authenticated/app/admin_/observabilidade")({beforeLoad:requireAdmin,component:Page,head:()=>({meta:[{title:"Observabilidade | Admin Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
