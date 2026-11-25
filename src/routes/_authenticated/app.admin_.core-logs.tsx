import {createFileRoute} from "@tanstack/react-router";
import Page,{requireAdmin} from "@/lib/backend/selected/core-logs";
export const Route=createFileRoute("/_authenticated/app/admin_/core-logs")({beforeLoad:requireAdmin,component:Page,head:()=>({meta:[{title:"Auditoria Core | Admin Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
