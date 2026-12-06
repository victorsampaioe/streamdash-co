import "./lib/error-capture";
import {backendConfig} from "./lib/backend/mode";
import {legacyMcpBlocked,legacyMcpUnavailable} from "./lib/backend/mcp-boundary";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Content-Security-Policy": [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self' https://*.lovable.app https://lovable.dev",
    // Turnstile (verificação anti-bot do cadastro) roda dentro de um iframe da Cloudflare.
    // Official TMDB-linked YouTube trailers play only as embedded previews.
    // This never grants script access to the iframe or permission to record it.
    "frame-src 'self' https://challenges.cloudflare.com https://www.youtube-nocookie.com https://www.youtube.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "style-src 'self' 'unsafe-inline' https:",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:",
    "connect-src 'self' https: wss:",
    "media-src 'self' blob: https:",
    "worker-src 'self' blob: https:",
    "form-action 'self'",

  ].join("; "),
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Preview hosts are not production landing pages; keep their copies out of search.
function isCloudflareHostingPreview(request: Request): boolean {
  const hostname = new URL(request.url).hostname.toLowerCase();
  return hostname === "staging.streammonitor.site" ||
    hostname === "streammonitor-cloudflare-preview.pages.dev" ||
    hostname.endsWith(".streammonitor-cloudflare-preview.pages.dev");
}

function withPreviewHeaders(request: Request, response: Response): Response {
  if (!isCloudflareHostingPreview(request)) return response;
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// This is only a configuration preflight, not a live authentication/payment test.
// Never return names or values of secrets and never perform financial writes.
function hostingPreflight(): Response {
  const authConfigured = Boolean(process.env.SUPABASE_URL &&
    process.env.SUPABASE_PUBLISHABLE_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY);
  const financeConfigured = Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN &&
    process.env.MERCADOPAGO_WEBHOOK_SECRET);
  const ready = authConfigured && financeConfigured;
  return new Response(JSON.stringify({ ready, check: "configuration_only" }), {
    status: ready ? 200 : 503,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    if(legacyMcpBlocked(new URL(request.url).pathname,backendConfig.mode))return withSecurityHeaders(legacyMcpUnavailable());
    if (isCloudflareHostingPreview(request) &&
      new URL(request.url).pathname === "/_hosting-preflight" &&
      request.method === "GET") {
      return withPreviewHeaders(request, withSecurityHeaders(hostingPreflight()));
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withPreviewHeaders(request, withSecurityHeaders(await normalizeCatastrophicSsrResponse(response)));
    } catch (error) {
      console.error(error);
      return withPreviewHeaders(request, withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      ));
    }
  },
};

