import {VitrineNavigation} from "@/components/vitrine/vitrine-navigation";
import {createFileRoute} from "@tanstack/react-router";
import {AppShell} from "@/components/app-shell";
import {NewsVitrinePanel} from "@/components/admin/news-vitrine-panel";
export const Route=createFileRoute("/_authenticated/vitrine-noticias")({
 ssr:false,
 component:()=> <AppShell><VitrineNavigation/><NewsVitrinePanel/></AppShell>,
 head:()=>({meta:[{title:"Vitrine de Notícias | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})
});
