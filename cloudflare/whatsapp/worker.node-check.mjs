import { normalizePhone, businessHours, mergeTexts, msg, adminMsg } from "./worker.mjs";
const assert = (c, m) => { if (!c) { console.error("FAIL", m); process.exit(1); } };
assert(normalizePhone("(85) 99999-1234") === "5585999991234", "br 11");
assert(normalizePhone("8533334444") === "558533334444", "br 10");
assert(normalizePhone("+55 85 99999-1234") === "5585999991234", "with 55");
assert(normalizePhone("123") === null, "short");
const t = Date.parse("2026-12-09T02:30:00Z"); // 23:30 BRT
const b = businessHours(t); assert(new Date(b).toISOString() === "2026-12-09T12:00:00.000Z", "next 9h BRT " + new Date(b).toISOString());
const t2 = Date.parse("2026-12-09T15:10:00Z"); assert(businessHours(t2) === t2, "inside window");
const t3 = Date.parse("2026-12-09T09:10:00Z"); // 06:10 BRT
assert(new Date(businessHours(t3)).toISOString() === "2026-12-09T12:00:00.000Z", "early morning");
assert(mergeTexts([{ text: "a" }]) === "a", "single");
assert(mergeTexts([{ text: "a" }, { text: "b" }]).includes("2 avisos"), "merged");
console.log(msg.down({ server_name: "Aura", host: "auratv.top", startedMs: Date.parse("2026-12-08T23:29:00Z") }));
console.log(msg.up({ server_name: "Aura", host: "auratv.top", startedMs: Date.parse("2026-12-08T23:29:00Z"), endedMs: Date.parse("2026-12-08T23:55:00Z") }));
console.log(msg.activation({ app_name: "CLOUDDY", mac: "x@gmail.com", status: "activated", expires_at: "2027-12-09" }));
console.log(msg.sub(3, Date.parse("2026-12-12T03:00:00Z")));
const ap = adminMsg.payment({ id: "x", plan: "monthly", amount_cents: 1500, paid_at: "2026-12-09T02:05:03Z", name: "Ana", email: "a@b.com", expires_at: "2027-01-09T02:05:03Z", renewal: true });
assert(ap.includes("Renovação") && ap.includes("R$ 15,00") && ap.includes("08/01/2027") || ap.includes("09/01/2027"), "admin payment");
assert(adminMsg.payment({ plan: "monthly", amount_cents: 1500, paid_at: "2026-12-09T02:05:03Z", renewal: false }).includes("Novo assinante"), "new sub");
assert(adminMsg.purchase("💰 NOVA COMPRA\n\nx").startsWith("*💰 NOVA COMPRA*"), "purchase bold");
console.log("ok");
