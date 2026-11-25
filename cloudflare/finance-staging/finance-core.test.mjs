// Support both the standalone Node test command and the project Vitest suite.
const { test } = process.env.VITEST ? await import("vitest") : await import("node:test"); import assert from "node:assert/strict";
import { processPaymentEvent, memoryFinanceStore } from "./finance-core.mjs";
const P = { id: "p1", user_id: "u1", amount_cents: 2500, status: "pending", provider_charge_id: "c1", external_reference: "ref-p1" };
const ev = (o = {}) => ({ eventId: "e1", paymentId: "p1", status: "approved", amountCents: 2500, externalReference: "ref-p1", chargeId: "c1", ...o });
test("shadow mode never applies", async () => { const s = memoryFinanceStore([P]); assert.equal((await processPaymentEvent(s, ev())).decision, "would_confirm"); assert.equal(s.ledger.length, 0); });
test("R$25 confirms once; replay and second event are duplicates", async () => {
  const s = memoryFinanceStore([P]);
  assert.equal((await processPaymentEvent(s, ev(), { mode: "apply" })).decision, "confirmed");
  assert.equal((await processPaymentEvent(s, ev(), { mode: "apply" })).decision, "duplicate");
  assert.equal((await processPaymentEvent(s, ev({ eventId: "e2" }), { mode: "apply" })).decision, "duplicate");
  assert.equal(s.ledger.length, 1);
});
test("concurrent events credit once", async () => {
  const s = memoryFinanceStore([P]);
  await Promise.all([1,2,3].map((i) => processPaymentEvent(s, ev({ eventId: "e" + i }), { mode: "apply" })));
  assert.equal(s.ledger.length, 1);
});
for (const [name, o, reason] of [["amount", { amountCents: 2499 }, "amount_mismatch"], ["reference", { externalReference: "ref-x" }, "reference_mismatch"], ["charge", { chargeId: "c9" }, "charge_mismatch"], ["status", { status: "pending" }, "not_approved"]])
  test(`rejects ${name} mismatch`, async () => { const s = memoryFinanceStore([P]); const r = await processPaymentEvent(s, ev(o), { mode: "apply" }); assert.equal(r.reason, reason); assert.equal(s.ledger.length, 0); });
