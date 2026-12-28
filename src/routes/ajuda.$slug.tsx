import {createFileRoute, redirect} from "@tanstack/react-router";
export const Route=createFileRoute("/ajuda/$slug")({beforeLoad:()=>{throw redirect({to:"/ativacao-de-aplicativos",replace:true});}});
