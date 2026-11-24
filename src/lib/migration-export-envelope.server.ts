/**
 * Private incremental export helpers (source side of the Cloudflare migration).
 * - Requests are authorized by an ECDSA P-256 signature from the migration Worker.
 * - Recoverable server credentials are sealed per record for a recipient RSA-OAEP
 *   public key; only the Worker that holds the private key (a Cloudflare secret)
 *   can open them. Plaintext never leaves process memory and is never logged.
 * Pure Web Crypto: no database access here.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

export const EXPORT_SIGNATURE_DOMAIN = "streammonitor-incremental-export-v1";
export const EXPORT_MAX_SKEW_MS = 120_000;

/** Same migration operator verification key already trusted by shadow-metadata. */
export const MIGRATION_VERIFY_KEY: JsonWebKey = {
  kty: "EC", crv: "P-256", key_ops: ["verify"], ext: true,
  x: "DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4",
  y: "GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0",
};

const b64 = (bytes: Uint8Array) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const b64u = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));

export function signedExportMessage(parts: {
  time: string; path: string; kind: string; resource: string; cursor: string;
}): string {
  return [EXPORT_SIGNATURE_DOMAIN, parts.time, "GET", parts.path, parts.kind, parts.resource, parts.cursor].join("\n");
}

export async function verifyExportSignature(
  headers: Headers,
  parts: { path: string; kind: string; resource: string; cursor: string },
  now = Date.now(),
  verifyKey: JsonWebKey = MIGRATION_VERIFY_KEY,
): Promise<boolean> {
  const time = headers.get("x-sm-migration-time") ?? "";
  const sig = headers.get("x-sm-migration-signature") ?? "";
  if (!/^\d{13}$/.test(time) || !/^[a-f0-9]{128}$/i.test(sig)) return false;
  if (Math.abs(now - Number(time)) > EXPORT_MAX_SKEW_MS) return false;
  try {
    const key = await crypto.subtle.importKey("jwk", verifyKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const raw = Uint8Array.from(sig.match(/.{2}/g) ?? [], (h) => parseInt(h, 16));
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw,
      enc.encode(signedExportMessage({ time, ...parts })));
  } catch {
    return false;
  }
}

// ---- keyset cursors -------------------------------------------------------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Raw Postgres timestamp text is kept verbatim so microseconds are never truncated.
const PG_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:\+00:00|Z)$/;

export type ChangeCursor = { u: string; i: string };

export function encodeChangeCursor(c: ChangeCursor): string {
  if (!PG_TS.test(c.u) || !UUID.test(c.i)) throw new Error("invalid_cursor");
  return b64u(JSON.stringify({ u: c.u, i: c.i }));
}
export function decodeChangeCursor(value: string): ChangeCursor | null {
  if (value === "") return null;
  if (value.length > 200 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("invalid_cursor");
  let parsed: unknown;
  try { parsed = JSON.parse(unb64u(value)); } catch { throw new Error("invalid_cursor"); }
  const c = parsed as Partial<ChangeCursor>;
  if (!c || typeof c.u !== "string" || typeof c.i !== "string" || !PG_TS.test(c.u) || !UUID.test(c.i))
    throw new Error("invalid_cursor");
  return { u: c.u, i: c.i.toLowerCase() };
}
export function decodeIdCursor(value: string): string | null {
  if (value === "") return null;
  if (!UUID.test(value)) throw new Error("invalid_cursor");
  return value.toLowerCase();
}

/** Order-sensitive digest of one id page; consumers compare full id sets to detect deletions. */
export async function idsChecksum(ids: string[]): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(ids.join("\n")));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---- recipient sealing ----------------------------------------------------
export type SealedField = { iv_b64: string; ciphertext_b64: string } | null;
export type SealedCredential = {
  server_id: string;
  algorithm: "RSA-OAEP-256+A256GCM";
  wrapped_key_b64: string;
  username: SealedField;
  password: SealedField;
};

const aad = (serverId: string, field: "username" | "password") =>
  enc.encode(`streammonitor:export:server:${serverId}:${field}:v1`);

/** Accepts only an RSA public JWK of at least 2048 bits; rejects any private member. */
export async function importRecipientPublicKey(jwkJson: string | undefined): Promise<CryptoKey> {
  if (!jwkJson || jwkJson.length > 4096) throw new Error("recipient_not_configured");
  let jwk: JsonWebKey;
  try { jwk = JSON.parse(jwkJson) as JsonWebKey; } catch { throw new Error("recipient_invalid"); }
  if (jwk.kty !== "RSA" || typeof jwk.n !== "string" || jwk.n.length < 342 || jwk.e !== "AQAB" ||
      "d" in jwk || "p" in jwk || "q" in jwk) throw new Error("recipient_invalid");
  return crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RSA-OAEP-256", ext: false },
    { name: "RSA-OAEP", hash: "SHA-256" }, false, ["wrapKey"]);
}

export async function sealCredentialForRecipient(
  serverId: string,
  creds: { username: string | null; password: string | null },
  recipient: CryptoKey,
): Promise<SealedCredential> {
  if (!UUID.test(serverId)) throw new Error("invalid_server_id");
  if (creds.username === null && creds.password === null) throw new Error("no_credentials");
  const dataKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const seal = async (field: "username" | "password", value: string | null): Promise<SealedField> => {
    if (value === null) return null;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(serverId, field) }, dataKey, enc.encode(value));
    return { iv_b64: b64(iv), ciphertext_b64: b64(new Uint8Array(ct)) };
  };
  const wrapped = await crypto.subtle.wrapKey("raw", dataKey, recipient, { name: "RSA-OAEP" });
  return {
    server_id: serverId,
    algorithm: "RSA-OAEP-256+A256GCM",
    wrapped_key_b64: b64(new Uint8Array(wrapped)),
    username: await seal("username", creds.username),
    password: await seal("password", creds.password),
  };
}

/** Recipient side (Cloudflare Worker). Never return or log the result. */
export async function openSealedCredential(sealed: SealedCredential, privateKey: CryptoKey) {
  if (sealed.algorithm !== "RSA-OAEP-256+A256GCM" || !UUID.test(sealed.server_id)) throw new Error("unsupported_envelope");
  const dataKey = await crypto.subtle.unwrapKey("raw", unb64(sealed.wrapped_key_b64), privateKey,
    { name: "RSA-OAEP" }, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const open = async (field: "username" | "password", value: SealedField) => {
    if (value === null) return null;
    const iv = unb64(value.iv_b64);
    if (iv.length !== 12) throw new Error("invalid_iv");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: aad(sealed.server_id, field) },
      dataKey, unb64(value.ciphertext_b64));
    return dec.decode(pt);
  };
  return { username: await open("username", sealed.username), password: await open("password", sealed.password) };
}
