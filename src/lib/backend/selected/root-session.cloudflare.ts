import type {AnyRouter} from "@tanstack/react-router";
import type {QueryClient} from "@tanstack/react-query";
// Cloudflare sign-in/sign-out is handled by verified cookie requests and explicit query invalidation.
// No legacy auth listener or browser token storage is mounted in the native build.
export function useBackendSessionLifecycle(_router:Pick<AnyRouter,"invalidate">,_queryClient:QueryClient){}
