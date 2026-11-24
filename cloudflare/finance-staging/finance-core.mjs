// Shadow finance core: decides payment confirmation exactly once.
// Never calls providers; never credits production. Store contract:
//  getPayment(id) -> {id,user_id,amount_cents,status,provider_charge_id,external_reference}
//  confirmOnce({paymentId,eventId,amountCents,chargeId}) -> {applied:boolean}
//    must atomically: insert event (unique eventId) + CAS status pending->paid + ledger entry.
export function validateConfirmation(payment, ev) {
  if (!payment) return { ok: false, reason: "payment_not_found" };
  if (ev.status !== "approved") return { ok: false, reason: "not_approved" };
  if (!Number.isInteger(ev.amountCents) || ev.amountCents !== payment.amount_cents)
    return { ok: false, reason: "amount_mismatch" };
  if (ev.externalReference !== payment.external_reference)
    return { ok: false, reason: "reference_mismatch" };
  if (payment.provider_charge_id && ev.chargeId !== payment.provider_charge_id)
    return { ok: false, reason: "charge_mismatch" };
  return { ok: true };
}

export async function processPaymentEvent(store, ev, { mode = "shadow" } = {}) {
  if (!ev?.eventId || !ev?.paymentId) return { decision: "rejected", reason: "invalid_event" };
  const payment = await store.getPayment(ev.paymentId);
  const v = validateConfirmation(payment, ev);
  if (!v.ok) return { decision: "rejected", reason: v.reason };
  if (payment.status === "paid") return { decision: "duplicate" };
  if (mode !== "apply") return { decision: "would_confirm", mode };
  const r = await store.confirmOnce({ paymentId: payment.id, eventId: ev.eventId, amountCents: ev.amountCents, chargeId: ev.chargeId });
  return { decision: r.applied ? "confirmed" : "duplicate" };
}

export function memoryFinanceStore(payments) {
  const map = new Map(payments.map((p) => [p.id, { ...p }]));
  const events = new Set(); const ledger = [];
  return {
    ledger, async getPayment(id) { const p = map.get(id); return p ? { ...p } : null; },
    async confirmOnce({ paymentId, eventId, amountCents }) {
      if (events.has(eventId)) return { applied: false };
      const p = map.get(paymentId);
      if (!p || p.status !== "pending") { events.add(eventId); return { applied: false }; }
      events.add(eventId); p.status = "paid"; ledger.push({ paymentId, amountCents });
      return { applied: true };
    },
  };
}

export function d1FinanceStore(db) {
  return {
    async getPayment(id) {
      return db.prepare("SELECT id,user_id,amount_cents,status,provider_charge_id,external_reference FROM shadow_payments WHERE id=?").bind(id).first();
    },
    async confirmOnce({ paymentId, eventId, amountCents, chargeId }) {
      const res = await db.batch([
        db.prepare("INSERT OR IGNORE INTO shadow_payment_events(event_id,payment_id,amount_cents,charge_id) VALUES(?,?,?,?)").bind(eventId, paymentId, amountCents, chargeId ?? null),
        db.prepare("UPDATE shadow_payments SET status='paid' WHERE id=? AND status='pending' AND changes()=1").bind(paymentId),
        db.prepare("INSERT INTO shadow_ledger(payment_id,amount_cents) SELECT ?,? WHERE changes()=1").bind(paymentId, amountCents),
      ]);
      return { applied: (res[2]?.meta?.changes ?? 0) === 1 };
    },
  };
}
