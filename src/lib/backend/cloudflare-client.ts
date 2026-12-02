/**
 * Browser client for the Cloudflare auth/API Worker (cloudflare/auth-staging).
 * Session cookies are HttpOnly; this module never sees or stores a token.
 * Tenant scope always comes from the server-side session: callers cannot
 * pass owner/user identifiers, so a client cannot widen its own access.
 */
export type CloudflareSession = {
  user: { id: string; email: string | null };
  roles: string[];
};

type Fetch = typeof fetch;
const FORBIDDEN_SCOPE_PARAMS = ["owner_id", "user_id", "tenant_id", "parent_id"];

export class CloudflareApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`Cloudflare API ${status}: ${code}`);
  }
}

function joinPath(base: string, path: string): string {
  if (!/^\/[A-Za-z0-9/_-]*(\?[A-Za-z0-9_=&.-]*)?$/.test(path) || path.includes("//") || path.includes(".."))
    throw new CloudflareApiError(400, "invalid_path");
  const query = new URLSearchParams(path.split("?")[1] ?? "");
  for (const name of FORBIDDEN_SCOPE_PARAMS)
    if (query.has(name)) throw new CloudflareApiError(400, "tenant_scope_from_session_only");
  return `${base}${path}`;
}

async function errorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error.slice(0, 64) : "request_failed";
  } catch {
    return "request_failed";
  }
}

/** Returns null only for a definitive "no session"; transient failures throw. */
export async function fetchCloudflareSession(base: string, fetchImpl: Fetch = fetch): Promise<CloudflareSession | null> {
  const response = await fetchImpl(joinPath(base, "/auth/me"), {
    method: "GET", credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
  const body = (await response.json()) as { user?: { id?: unknown; email?: unknown }; roles?: unknown };
  if (!body.user || typeof body.user.id !== "string" || !body.user.id) throw new CloudflareApiError(502, "invalid_session_payload");
  const roles = Array.isArray(body.roles) ? body.roles.filter((r): r is string => typeof r === "string") : [];
  return { user: { id: body.user.id, email: typeof body.user.email === "string" ? body.user.email : null }, roles };
}

async function csrfToken(base: string, fetchImpl: Fetch): Promise<string> {
  const response = await fetchImpl(joinPath(base, "/auth/csrf"), { method: "GET", credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
  const body = (await response.json()) as { csrf?: unknown };
  if (typeof body.csrf !== "string" || !body.csrf) throw new CloudflareApiError(502, "csrf_unavailable");
  return body.csrf;
}

/** JSON call to the Cloudflare API. Mutations carry the session-bound CSRF token. */
export async function cloudflareApi<T>(
  base: string, path: string,
  init: { method?: "GET" | "POST"; body?: Record<string, unknown> } = {},
  fetchImpl: Fetch = fetch,
): Promise<T> {
  const method = init.method ?? "GET";
  const url = joinPath(base, path);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = await csrfToken(base, fetchImpl);
  }
  const response = await fetchImpl(url, {
    method, credentials: "same-origin", cache: "no-store", headers, redirect: "error",
    ...(method !== "GET" ? { body: JSON.stringify(init.body ?? {}) } : {}),
  });
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
  return (await response.json()) as T;
}

export async function cloudflareLogout(base: string, fetchImpl: Fetch = fetch): Promise<void> {
  await cloudflareApi(base, "/auth/logout", { method: "POST" }, fetchImpl);
}

/** Multipart mutation for private R2 objects; tenant scope remains server-derived. */
export async function cloudflareForm<T>(base: string, path: string, form: FormData, fetchImpl: Fetch = fetch): Promise<T> {
  const response = await fetchImpl(joinPath(base, path), {
    method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { Accept: "application/json", "X-CSRF-Token": await csrfToken(base, fetchImpl) }, body: form,
  });
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
  return (await response.json()) as T;
}

/** Pre-session authentication: cookies are issued exclusively by the Worker. */
export async function cloudflarePasswordLogin(base: string, email: string, password: string, fetchImpl: Fetch = fetch): Promise<void> {
  const response = await fetchImpl(joinPath(base, "/auth/password"), {
    method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
  const session = await fetchCloudflareSession(base, fetchImpl);
  if (!session) throw new CloudflareApiError(401, "authentication_required");
}

/** Generic success protects account enumeration; it is not proof of delivery. */
export async function requestCloudflareLoginLink(base: string, email: string, fetchImpl: Fetch = fetch): Promise<void> {
  const response = await fetchImpl(joinPath(base, "/auth/request"), {
    method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
}

async function prePost(base: string, path: string, body: Record<string, unknown>, fetchImpl: Fetch): Promise<void> {
  const response = await fetchImpl(joinPath(base, path), {
    method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new CloudflareApiError(response.status, await errorCode(response));
}

const RECOVERY_TOKEN = /^[A-Za-z0-9_-]{32,128}$/;
/** Reads the one-time token from the URL fragment (never sent to servers or logs). */
export function readFragmentToken(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  return token && RECOVERY_TOKEN.test(token) ? token : null;
}

/** Generic answer by design: never reveals whether the e-mail has an account. */
export function requestCloudflareRecovery(base: string, email: string, fetchImpl: Fetch = fetch): Promise<void> {
  return prePost(base, "/auth/recover", { email: email.trim().toLowerCase() }, fetchImpl);
}
export function completeCloudflareRecovery(base: string, token: string, password: string, fetchImpl: Fetch = fetch): Promise<void> {
  if (!RECOVERY_TOKEN.test(token)) return Promise.reject(new CloudflareApiError(400, "invalid_token"));
  return prePost(base, "/auth/recover/complete", { token, password }, fetchImpl);
}
/** Signup always starts with a mailed confirmation; no account exists before it is completed. */
export function requestCloudflareSignup(base: string, email: string, fetchImpl: Fetch = fetch): Promise<void> {
  return prePost(base, "/auth/signup/request", { email: email.trim().toLowerCase() }, fetchImpl);
}
