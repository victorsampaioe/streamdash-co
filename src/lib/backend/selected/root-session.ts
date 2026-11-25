import {useEffect} from "react";
import type {AnyRouter} from "@tanstack/react-router";
import type {QueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {clearVideoJobOnSignOut} from "@/lib/vitrine-video-background-job";
export function useBackendSessionLifecycle(router:Pick<AnyRouter,"invalidate">,queryClient:QueryClient){
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if(event==="SIGNED_OUT"){clearVideoJobOnSignOut();queryClient.clear();}
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);
}
