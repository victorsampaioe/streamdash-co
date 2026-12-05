import {createFileRoute} from "@tanstack/react-router";
import {requireAdminRoute} from "@/lib/backend/selected/admin-route-guard";
import {AdminVideoTemplatePanel} from "@/components/vitrine/video-template-admin";

export const Route=createFileRoute("/_authenticated/app/admin_/modelos-video")({
  ssr:false,
  beforeLoad: requireAdminRoute,
  component:AdminVideoTemplatePanel,
  head:()=>({meta:[
    {title:"Biblioteca de Vídeos · Admin | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"}
  ]})
});
