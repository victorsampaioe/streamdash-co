import { checkWhatsappBridgeSignature } from "@/lib/whatsapp-bridge-auth.server";

/**
 * Short-lived token minted by the WhatsApp worker for one art render:
 *   base64url(JSON payload) + "." + hex(ECDSA P-256 signature of the base64url part)
 * Signed with the same key as the feed (public half in app_settings).
 */
export type ArtTokenPayload = {
  o: string;                       // owner (reseller) id
  s: "football" | "basketball" | "ufc";
  th: "blue" | "purple" | "red" | "cards-red" | "cards-blue" | "cards-purple" | "dia-red" | "dia-blue" | "dia-purple" | "gold-red" | "gold-blue" | "gold-purple";   // football arena theme, or the "Cards com Jogador" color
  d: string;                       // YYYY-MM-DD (Brasília)
  exp: number;                     // ms epoch
};

function b64urlDecode(s: string): string {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return new TextDecoder().decode(Uint8Array.from(atob(pad), (c) => c.charCodeAt(0)));
}

export async function verifyArtToken(token: string, now = Date.now()): Promise<ArtTokenPayload | null> {
  const m = /^([A-Za-z0-9_-]{10,800})\.([a-f0-9]{128})$/i.exec(token || "");
  if (!m) return null;
  if ((await checkWhatsappBridgeSignature(m[1], m[2])) !== "ok") return null;
  let p: any;
  try { p = JSON.parse(b64urlDecode(m[1])); } catch { return null; }
  if (!p || typeof p !== "object") return null;
  if (!/^[0-9a-f-]{36}$/i.test(p.o) || !["football", "basketball", "ufc"].includes(p.s) ||
      !["blue", "purple", "red", "cards-red", "cards-blue", "cards-purple", "dia-red", "dia-blue", "dia-purple", "gold-red", "gold-blue", "gold-purple"].includes(p.th) || !/^\d{4}-\d{2}-\d{2}$/.test(p.d) ||
      !Number.isFinite(p.exp) || p.exp < now || p.exp > now + 60 * 60_000) return null;
  return p as ArtTokenPayload;
}
