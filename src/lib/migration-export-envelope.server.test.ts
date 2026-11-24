import { describe, expect, it } from "vitest";
import {
  decodeChangeCursor, decodeIdCursor, encodeChangeCursor, idsChecksum, importRecipientPublicKey,
  openSealedCredential, sealCredentialForRecipient, signedExportMessage, verifyExportSignature,
} from "./migration-export-envelope.server";

const SERVER = "11111111-2222-4333-8444-555555555555";

async function recipient() {
  const pair = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["wrapKey", "unwrapKey"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { pair, publicJwk: JSON.stringify({ kty: jwk.kty, n: jwk.n, e: jwk.e }), privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey) };
}

describe("sealed credential export", () => {
  it("round-trips only with the recipient private key and never emits plaintext", async () => {
    const r = await recipient();
    const pub = await importRecipientPublicKey(r.publicJwk);
    const sealed = await sealCredentialForRecipient(SERVER, { username: "user-x", password: "pw-y" }, pub);
    expect(JSON.stringify(sealed)).not.toContain("user-x");
    expect(JSON.stringify(sealed)).not.toContain("pw-y");
    await expect(openSealedCredential(sealed, r.pair.privateKey)).resolves.toEqual({ username: "user-x", password: "pw-y" });
    const other = await recipient();
    await expect(openSealedCredential(sealed, other.pair.privateKey)).rejects.toThrow();
  });
  it("binds ciphertext to the server id and field", async () => {
    const r = await recipient();
    const sealed = await sealCredentialForRecipient(SERVER, { username: "u", password: "p" }, await importRecipientPublicKey(r.publicJwk));
    await expect(openSealedCredential({ ...sealed, server_id: "99999999-2222-4333-8444-555555555555" }, r.pair.privateKey)).rejects.toThrow();
    await expect(openSealedCredential({ ...sealed, username: sealed.password, password: sealed.username }, r.pair.privateKey)).rejects.toThrow();
  });
  it("rejects private keys, weak keys and missing configuration", async () => {
    const r = await recipient();
    await expect(importRecipientPublicKey(undefined)).rejects.toThrow("recipient_not_configured");
    await expect(importRecipientPublicKey(JSON.stringify(r.privateJwk))).rejects.toThrow("recipient_invalid");
    await expect(importRecipientPublicKey(JSON.stringify({ kty: "RSA", n: "abc", e: "AQAB" }))).rejects.toThrow("recipient_invalid");
  });
});

describe("incremental cursors", () => {
  it("keeps microsecond timestamps verbatim and validates input", () => {
    const c = { u: "2026-11-24T12:00:00.123456+00:00", i: SERVER };
    expect(decodeChangeCursor(encodeChangeCursor(c))).toEqual(c);
    expect(decodeChangeCursor("")).toBeNull();
    expect(() => decodeChangeCursor(btoa(JSON.stringify({ u: "x),id.gt.(0", i: SERVER })))).toThrow("invalid_cursor");
    expect(() => decodeIdCursor("1,2")).toThrow("invalid_cursor");
  });
  it("checksums are deterministic and change when an id disappears", async () => {
    const a = await idsChecksum(["a", "b", "c"]);
    expect(await idsChecksum(["a", "b", "c"])).toBe(a);
    expect(await idsChecksum(["a", "c"])).not.toBe(a);
  });
});

describe("export request signature", () => {
  async function signer() {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    const verifyKey = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const sign = async (time: string, parts: { path: string; kind: string; resource: string; cursor: string }) => {
      const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(signedExportMessage({ time, ...parts })));
      return new Headers({ "x-sm-migration-time": time, "x-sm-migration-signature": [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("") });
    };
    return { verifyKey, sign };
  }
  const parts = { path: "/api/public/migration/incremental-export", kind: "changes", resource: "payments", cursor: "" };
  it("accepts a fresh signature and rejects tampering, skew and foreign keys", async () => {
    const s = await signer();
    const now = 1_790_000_000_000;
    const h = await s.sign(String(now), parts);
    expect(await verifyExportSignature(h, parts, now, s.verifyKey)).toBe(true);
    expect(await verifyExportSignature(h, { ...parts, resource: "servers" }, now, s.verifyKey)).toBe(false);
    expect(await verifyExportSignature(h, { ...parts, kind: "credentials" }, now, s.verifyKey)).toBe(false);
    expect(await verifyExportSignature(h, parts, now + 121_000, s.verifyKey)).toBe(false);
    expect(await verifyExportSignature(h, parts, now, (await signer()).verifyKey)).toBe(false);
  });
});
