import { describe, expect, it, vi } from "vitest";

const store: { value: unknown } = { value: null };
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: store.value ? { value: store.value } : null, error: null }) }) }) }) },
}));

describe("whatsapp bridge signature", () => {
  it("accepts the worker's WebCrypto signature and rejects tampering", async () => {
    const { checkWhatsappBridgeSignature } = await import("./whatsapp-bridge-auth.server");
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    const pub = await crypto.subtle.exportKey("jwk", kp.publicKey);
    store.value = { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y };
    const body = JSON.stringify({ ts: 1, since: "x" });
    const sig = [...new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, new TextEncoder().encode(body)))]
      .map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(await checkWhatsappBridgeSignature(body, sig)).toBe("ok");
    expect(await checkWhatsappBridgeSignature(body + " ", sig)).toBe("bad_signature");
    expect(await checkWhatsappBridgeSignature(body, null)).toBe("no_signature");
  });
});
