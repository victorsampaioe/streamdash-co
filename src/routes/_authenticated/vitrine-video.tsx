import {createFileRoute,redirect} from "@tanstack/react-router";
import {getAdminRadarAccess} from "@/lib/backend/selected/admin-radar";
import {CinematicStudio} from "@/components/vitrine/cinematic-studio";

export const Route=createFileRoute("/_authenticated/vitrine-video")({
  ssr:false,
  beforeLoad:async()=>{
    const access=await getAdminRadarAccess();
    if(access==="anonymous")throw redirect({to:"/auth"});
    if(access!=="allowed")throw redirect({to:"/app"});
  },
  component:()=> <CinematicStudio mode="video"/>,
  head:()=>({meta:[
    {title:"Vitrine Vídeo MP4 · Admin | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"},
  ]}),
});
