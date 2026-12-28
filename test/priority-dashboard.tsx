import React from "react";
import {createRoot} from "react-dom/client";
import { createRootRoute, createRoute, createRouter, createMemoryHistory, RouterProvider, Outlet } from "@tanstack/react-router";
import PriorityDashboard from "../src/components/dashboard/priority-dashboard";
const root=createRootRoute({component:()=> <><header className="fixture-head">Stream <span>Monitor</span></header><main className="fixture-main"><Outlet/></main></>});
const dashboard=createRoute({getParentRoute:()=>root,path:"/app",component:PriorityDashboard});
const destinations=["/app/ativacao-aplicativos","/app/tvplus-express","/app/ativacao-anual","/vitrine-banner","/vitrine-futebol","/vitrine-basquete","/vitrine-ufc","/vitrine-ai","/vitrine-precos","/vitrine-video-modelos","/vitrine-noticias","/app/whatsapp","/app/sorteios","/app/subscription"].map(path=>createRoute({getParentRoute:()=>root,path,component:()=> <div>Destino verificado</div>}));
const router=createRouter({routeTree:root.addChildren([dashboard,...destinations]),history:createMemoryHistory({initialEntries:["/app"]})});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router}/>);
