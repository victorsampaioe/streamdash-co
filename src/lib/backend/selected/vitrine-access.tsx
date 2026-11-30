import {type ReactNode} from "react";
import {useServerFn} from "@tanstack/react-start";
import {checkPremiumFeature} from "@/lib/premium-feature-access";
import {AppShell} from "@/components/app-shell";
import {supabase} from "@/integrations/supabase/client";
export function usePremiumVitrineAccess(){return useServerFn(checkPremiumFeature);}
export function VitrinePreviewShell({children}:{children:ReactNode}){return <AppShell>{children}</AppShell>;}
export async function checkVitrineAdmin(expectedOwner:string){
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user||user.id!==expectedOwner)throw Error("Sessão indisponível.");
 const r=await supabase.rpc("has_role",{_user_id:user.id,_role:"admin"});
 if(r.error)throw r.error;return r.data===true;
}
