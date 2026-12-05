import {createFileRoute} from "@tanstack/react-router";
import {requireAdminRoute} from "@/lib/backend/selected/admin-route-guard";
import {CinematicStudio} from "@/components/vitrine/cinematic-studio";

export const Route=createFileRoute("/_authenticated/vitrine-video")({
  ssr:false,
  beforeLoad:requireAdminRoute,
  component:()=> <CinematicStudio mode="video"/>,
  head:()=>({meta:[
    {title:"Vitrine Vídeo MP4 · Admin | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"},
  ]}),
});
