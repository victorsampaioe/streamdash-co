/**
 * Shared session hooks for the global entries (start.ts, __root.tsx).
 * The legacy browser SDK is loaded lazily and only in legacy mode, so in
 * Cloudflare mode the app shell never downloads or runs it. Legacy behaviour
 * is unchanged: same bearer token, same auth-state events.
 */
import { backendConfig, type BackendConfig } from "./mode";

export type AuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "USER_UPDATED" | "OTHER";

export async function legacyBearerHeaders(cfg: BackendConfig = backendConfig): Promise<Record<string, string>> {
  if (cfg.mode !== "legacy" || typeof window === "undefined") return {};
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Subscribes to session changes; returns an unsubscribe function. */
export function subscribeAuthEvents(
  cb: (event: AuthEvent) => void,
  cfg: BackendConfig = backendConfig,
): () => void {
  if (cfg.mode !== "legacy" || typeof window === "undefined") return () => {};
  let cancelled = false;
  let unsub: (() => void) | null = null;
  void import("@/integrations/supabase/client").then(({ supabase }) => {
    if (cancelled) return;
    const { data } = supabase.auth.onAuthStateChange((e) => {
      cb(e === "SIGNED_IN" || e === "SIGNED_OUT" || e === "USER_UPDATED" ? e : "OTHER");
    });
    unsub = () => data.subscription.unsubscribe();
  });
  return () => { cancelled = true; unsub?.(); };
}
