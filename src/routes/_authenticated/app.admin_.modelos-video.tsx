import {createFileRoute,redirect} from "@tanstack/react-router";
import {getAdminRadarAccess} from "@/lib/backend/selected/admin-radar";
import {AdminVideoTemplatePanel} from "@/components/vitrine/video-template-admin";

export const Route=createFileRoute("/_authenticated/app/admin_/modelos-video")({
  ssr:false,
  beforeLoad:async()=>{
    const access=await getAdminRadarAccess();
    if(access==="anonymous")throw redirect({to:"/auth"});
    if(access!=="allowed")throw redirect({to:"/app"});
  },
  component:AdminVideoTemplatePanel,
  head:()=>({meta:[
    {title:"Biblioteca de Vídeos · Admin | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"}
  ]})
});
