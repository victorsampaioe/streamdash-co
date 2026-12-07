import { isNormalizedActivationMac, normalizeActivationMac } from "@/lib/activation-mac";

/**
 * Apps whose license is tied to the customer's e-mail (Gmail) instead of a
 * device MAC. Keep in sync with EMAIL_ID_APPS in both Cloudflare workers
 * (cloudflare/asaas-ativacoes-nova-conta/worker.js and
 * cloudflare/app-activations/worker.js).
 */
export const EMAIL_ACTIVATION_APP_IDS: ReadonlySet<string> = new Set([
  "1704893723251x643314035887587760", // CLOUDDY
]);

export type ActivationIdentifierKind = "mac" | "email";

export function activationIdentifierKind(appId: string | null | undefined): ActivationIdentifierKind {
  return appId && EMAIL_ACTIVATION_APP_IDS.has(appId) ? "email" : "mac";
}

const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;

/** Lower-cased, trimmed e-mail, or null. Same rule as the workers. */
export function normalizeActivationEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v.length < 6 || v.length > 254 || v.includes("..")) return null;
  return EMAIL.test(v) ? v : null;
}

export function normalizeActivationIdentifier(appId: string | null | undefined, value: unknown): string | null {
  return activationIdentifierKind(appId) === "email"
    ? normalizeActivationEmail(value)
    : normalizeActivationMac(value);
}

/** True when `value` is already in the stored/normalized form for this app. */
export function isNormalizedActivationIdentifier(appId: string | null | undefined, value: unknown): value is string {
  if (activationIdentifierKind(appId) === "email")
    return typeof value === "string" && normalizeActivationEmail(value) === value;
  return isNormalizedActivationMac(value);
}

export function activationIdentifierLabel(appId: string | null | undefined): string {
  return activationIdentifierKind(appId) === "email" ? "Gmail" : "MAC";
}
