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

export const IBO_PLAYER_APP_ID="1704893631925x176586575932592640";
/** The IBO Player device identifier may use letters outside hexadecimal. Preserve its case. */
export function normalizeIboMac(value:unknown):string|null{
 if(typeof value!=="string"||value.length>64)return null;
 const v=value.trim();
 if(!/^([A-Za-z0-9]{2}:){5}[A-Za-z0-9]{2}$/.test(v)&&!/^([A-Za-z0-9]{2}-){5}[A-Za-z0-9]{2}$/.test(v)&&! /^[A-Za-z0-9]{12}$/.test(v))return null;
 const raw=v.replace(/[:-]/g,"");
 if(/^(0{12}|F{12})$/i.test(raw))return null;
 return (/^[0-9A-F]{12}$/i.test(raw)?raw.toUpperCase():raw).match(/.{2}/g)!.join(":");
}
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
    : appId===IBO_PLAYER_APP_ID?normalizeIboMac(value):normalizeActivationMac(value);
}

/** True when `value` is already in the stored/normalized form for this app. */
export function isNormalizedActivationIdentifier(appId: string | null | undefined, value: unknown): value is string {
  if (activationIdentifierKind(appId) === "email")
    return typeof value === "string" && normalizeActivationEmail(value) === value;
  return appId===IBO_PLAYER_APP_ID?typeof value==="string"&&normalizeIboMac(value)===value:isNormalizedActivationMac(value);
}

export function activationIdentifierLabel(appId: string | null | undefined): string {
  return activationIdentifierKind(appId) === "email" ? "Gmail" : "MAC";
}
