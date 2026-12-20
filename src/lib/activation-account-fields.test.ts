import { describe, expect, it } from "vitest";
import { activationAppPasswordSchema, validActivationAccountFields } from "./activation-account-fields";

const CLOUDDY = "1704893723251x643314035887587760";
describe("Campos obrigatórios CLOUDDY", () => {
  it("exige e-mail válido e senha juntos antes de conferir ou pagar", () => {
    expect(validActivationAccountFields(CLOUDDY, "cliente@example.test", "")).toBe(false);
    expect(validActivationAccountFields(CLOUDDY, "inválido", "senha-ficticia")).toBe(false);
    expect(validActivationAccountFields(CLOUDDY, "", "senha-ficticia")).toBe(false);
    expect(validActivationAccountFields(CLOUDDY, "cliente@example.test", "senha-ficticia")).toBe(true);
  });
  it("rejeita senha vazia, controles e excesso sem truncar ou transformar", () => {
    for (const value of ["", "   ", "a\n", "a\u0000", "a".repeat(65)]) {
      expect(activationAppPasswordSchema.safeParse(value).success).toBe(false);
    }
    for (const value of ["a", "a".repeat(64), "  Áb!@ #🔒  "]) {
      expect(activationAppPasswordSchema.parse(value)).toBe(value);
    }
  });
  it("mantém seleção MAC sem exigir senha nos demais aplicativos", () => {
    expect(validActivationAccountFields("other-app", "AA:BB:CC:DD:EE:FF", "")).toBe(true);
    expect(validActivationAccountFields("other-app", "cliente@example.test", "senha-ficticia")).toBe(false);
    expect(validActivationAccountFields("1704893631925x176586575932592640", "gz:a5:uz:jo:4r:6k", "")).toBe(true);
  });
});