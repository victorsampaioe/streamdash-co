/**
 * Backend selection for the panel. Legacy (current production backend) is the
 * default and the rollback target: unsetting VITE_BACKEND_MODE restores it.
 * Cloudflare mode requires a same-origin API path because the staging auth
 * Worker issues host-only `__Host-` cookies.
 */
export type BackendMode = "legacy" | "cloudflare";
export type BackendConfig = { mode: BackendMode; apiBase: string | null };

const SAME_ORIGIN_PATH = /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;

export function resolveBackendConfig(env: Record<string, unknown>): BackendConfig {
  const mode = env["VITE_BACKEND_MODE"];
  const base = env["VITE_CLOUDFLARE_API_BASE"];
  if (mode !== "cloudflare") return { mode: "legacy", apiBase: null };
  if (typeof base !== "string" || !SAME_ORIGIN_PATH.test(base) || base.length > 64)
    throw new Error("Cloudflare backend requires a valid same-origin API path.");
  return { mode: "cloudflare", apiBase: base };
}

export const backendConfig: BackendConfig = resolveBackendConfig(
  import.meta.env as unknown as Record<string, unknown>,
);
