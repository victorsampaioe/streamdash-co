# Cloudflare migration evidence — 2026-11-24

## Verified directly
- Pilot email login: one sent and consumed challenge; one active session observed in D1. Pilot allowlist: one account. The pilot has no production authority.
- Read-only account dashboard deployed; the five underlying D1 queries succeeded for the permitted session identity; an identity outside the pilot allowlist returned zero eligible profiles.
- Row-by-row comparison of source and D1: 230 auth identities (ID/email), 230 profiles (ID, credits and hierarchy), 289 roles, 131 subscriptions, 112 payments and five reseller wallets; no discrepancies in the selected columns. Also compared four credit history entries, 41 reseller credit history entries, 13 referrals, two commissions, zero redemptions and three credit-pack definitions; no discrepancies.
- R2 private backup and isolated D1 restore: 812 rows across profiles, roles, wallets, subscriptions, payments and ledger, exact round-trip comparison. This is a metadata-only backup, not a complete PostgreSQL restore; no email, passwords or provider secrets were included. The restore used the existing restore-lab database, not the production authority.
- Production PostgreSQL: 164 public tables with RLS enabled.

## Still blocked
- Private source connection for encrypted password/server credential migration; encrypted envelopes were empty at inspection.
- Complete and continuously consistent live sync, including deletions and concurrent financial changes.
- Actual financial writes, authenticated payment-provider webhooks, entitlement transactions and replay handling; the financial staging Worker has no provider secret bindings.
- End-to-end Telegram delivery, full PostgreSQL backup restore, production frontend replacement and new registration with mandatory verified email.
- Keep migration_cutover_control.enabled=0; do not change production traffic until all acceptance criteria pass. The read-only comparison does not certify financial mutation correctness.

No credentials, email addresses, raw customer data or tokens are included in this report.
