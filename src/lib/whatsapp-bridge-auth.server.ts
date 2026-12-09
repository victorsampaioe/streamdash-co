import { createPublicKey, verify } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Trust only feed requests signed by the WhatsApp worker. The private key
 * stays in that worker's D1; only the public JWK is stored here.
 * ECDSA P-256, SHA-256, P1363 encoding (same scheme as the edge monitor).
 */
export async function verifyWhatsappBridgeSignature(message: string, signature: string | null): Promise<boolean> {
  return (await checkWhatsappBridgeSignature(message, signature)) === "ok";
}

/** Same check, with a non-secret reason for operators when it fails. */
export async function checkWhatsappBridgeSignature(message: string, signature: string | null): Promise<"ok" | "no_signature" | "no_key" | "bad_key" | "bad_signature"> {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return "no_signature";
  const { data, error } = await supabaseAdmin.from("app_settings")
    .select("value").eq("key", "whatsapp_bridge_public_jwk").maybeSingle();
  if (error || !data?.value) return "no_key";
  try {
    const jwk = data.value as Record<string, unknown>;
    if (jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string" || "d" in jwk)
      return "bad_key";
    const key = createPublicKey({ key: jwk as any, format: "jwk" });
    return verify("sha256", Buffer.from(message), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "hex"))
      ? "ok" : "bad_signature";
  } catch {
    return "bad_key";
  }
}
