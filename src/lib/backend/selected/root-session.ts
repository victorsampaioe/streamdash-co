import {useEffect} from "react";
import type {AnyRouter} from "@tanstack/react-router";
import type {QueryClient} from "@tanstack/react-query";
import {subscribeAuthEvents} from "@/lib/backend/legacy-session";
import {clearVideoJobOnSignOut} from "@/lib/vitrine-video-background-job";
export function useBackendSessionLifecycle(router:Pick<AnyRouter,"invalidate">,queryClient:QueryClient){
  useEffect(() => {
    return subscribeAuthEvents((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if(event==="SIGNED_OUT"){clearVideoJobOnSignOut();queryClient.clear();}
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
  }, [router, queryClient]);
}
