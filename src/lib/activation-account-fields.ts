import { z } from "zod";
import { activationIdentifierKind, isNormalizedActivationIdentifier } from "./activation-identifier";

// Validate without transforming the password. The existing server remains authoritative.
export const activationAppPasswordSchema = z.string().min(1).max(64)
  .refine(value => value.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(value));

export function validActivationAccountFields(appId: string | null | undefined, identifier: string, password: string): boolean {
  return !!appId && isNormalizedActivationIdentifier(appId, identifier) &&
    (activationIdentifierKind(appId) !== "email" || activationAppPasswordSchema.safeParse(password).success);
}