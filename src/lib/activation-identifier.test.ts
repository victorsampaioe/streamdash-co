import { describe, expect, it } from "vitest";
import {
  activationIdentifierKind,
  activationIdentifierLabel,
  isNormalizedActivationIdentifier,
  normalizeActivationEmail,
  normalizeActivationIdentifier,
} from "./activation-identifier";

const CLOUDDY = "1704893723251x643314035887587760";
const OTHER = "d3582449-425e-4fd9-b93e-cdc7a857a088";

describe("activation identifier", () => {
  it("asks Gmail only for CLOUDDY", () => {
    expect(activationIdentifierKind(CLOUDDY)).toBe("email");
    expect(activationIdentifierLabel(CLOUDDY)).toBe("Gmail");
    expect(activationIdentifierKind(OTHER)).toBe("mac");
    expect(activationIdentifierKind(null)).toBe("mac");
  });

  it("normalizes e-mails", () => {
    expect(normalizeActivationEmail("  Cliente.Teste@Gmail.com ")).toBe("cliente.teste@gmail.com");
    expect(normalizeActivationEmail("sem-arroba.gmail.com")).toBeNull();
    expect(normalizeActivationEmail("a..b@gmail.com")).toBeNull();
    expect(normalizeActivationEmail("x@gmail")).toBeNull();
    expect(normalizeActivationEmail("AA:BB:CC:DD:EE:FF")).toBeNull();
  });

  it("accepts the exact IBO alphanumeric ID without weakening other apps",()=>{
    const ibo="1704893631925x176586575932592640";
    expect(normalizeActivationIdentifier(ibo,"gz:a5:uz:jo:4r:6k")).toBe("gz:a5:uz:jo:4r:6k");
    expect(isNormalizedActivationIdentifier(ibo,"gz:a5:uz:jo:4r:6k")).toBe(true);
    expect(normalizeActivationIdentifier(OTHER,"gz:a5:uz:jo:4r:6k")).toBeNull();
    expect(normalizeActivationIdentifier(ibo,"gz:a5:uz:jo:4r:6!")).toBeNull();
    expect(normalizeActivationIdentifier(ibo,"00:00:00:00:00:00")).toBeNull();
    expect(normalizeActivationIdentifier(ibo,"aa:bb:cc:dd:ee:ff")).toBe("AA:BB:CC:DD:EE:FF");
  });
  it("keeps MAC rules for every other app", () => {
    expect(normalizeActivationIdentifier(OTHER, "aabbccddeeff")).toBe("AA:BB:CC:DD:EE:FF");
    expect(normalizeActivationIdentifier(OTHER, "cliente@gmail.com")).toBeNull();
    expect(normalizeActivationIdentifier(CLOUDDY, "AA:BB:CC:DD:EE:FF")).toBeNull();
    expect(isNormalizedActivationIdentifier(CLOUDDY, "cliente@gmail.com")).toBe(true);
    expect(isNormalizedActivationIdentifier(CLOUDDY, "Cliente@gmail.com")).toBe(false);
  });
});
