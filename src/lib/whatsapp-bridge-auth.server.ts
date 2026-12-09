import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Trust only feed requests signed by the WhatsApp worker. The private key
 * stays in that worker's D1; only the public JWK is stored here.
 * ECDSA P-256 / SHA-256 with a raw (r||s) signature, verified with WebCrypto
 * so it runs the same on Node and on edge runtimes (node:crypto JWK keys are
 * not available on the hosting runtime).
 */
export async function verifyWhatsappBridgeSignature(message: string, signature: string | null): Promise<boolean> {
  return (await checkWhatsappBridgeSignature(message, signature)) === "ok";
}

const hexToBytes = (hex: string) => new Uint8Array(hex.match(/.{2}/g)!.map((b) => parseInt(b, 16)));

/** Same check, with a non-secret reason for operators when it fails. */
export async function checkWhatsappBridgeSignature(message: string, signature: string | null): Promise<"ok" | "no_signature" | "no_key" | "bad_key" | "bad_signature"> {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return "no_signature";
  const { data, error } = await supabaseAdmin.from("app_settings")
    .select("value").eq("key", "whatsapp_bridge_public_jwk").maybeSingle();
  if (error || !data?.value) return "no_key";
  const jwk = data.value as Record<string, unknown>;
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string" || "d" in jwk)
    return "bad_key";
  let key: CryptoKey;
  try {
    key = await globalThis.crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, ext: true },
      { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  } catch {
    return "bad_key";
  }
  try {
    const ok = await globalThis.crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key,
      hexToBytes(signature), new TextEncoder().encode(message));
    return ok ? "ok" : "bad_signature";
  } catch {
    return "bad_signature";
  }
}
