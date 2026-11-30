import {createFileRoute,redirect} from "@tanstack/react-router";

// Retired storefront: preserve old bookmarks without reopening checkout.
// Historical orders and financial records remain intact.
export const Route=createFileRoute("/_authenticated/app/store")({
 beforeLoad:()=>{throw redirect({to:"/app",replace:true});},
 component:()=>null,
});
