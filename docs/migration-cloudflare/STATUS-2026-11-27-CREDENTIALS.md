# Cloudflare migration — 27/11/2026
Read-only production audit and shadow Worker repair. No change to DNS, authentication, payment routing, or customer sessions.

- Deployed reconciliation Worker version b210e8a7-4a92-48e3-93cc-428b42f39170 (100%). The credential export scans mutable updated_at cursors; repeated server IDs are deduplicated, only newer envelopes replace older revisions. Envelope shape, UUID, timestamp, algorithm, RSA key length and AES-GCM field checks remain enforced; errors have non-sensitive codes.
- Before: run at 13:24:18 UTC failed at 150 records / 3 pages (sealed_envelope_invalid). After: run at 13:26:18 UTC completed, 184 unique records / 4 pages. All 184 currently required, non-tombstoned server credential envelopes verified in D1. This is not production credential activation, nor proof of a transactionally consistent full snapshot.
- Current non-tombstoned auth accounts: 390; confirmed, enabled accounts: 374; verified RSA envelopes among them: 229; gap: 145. No native auth_users records in isolated/pilot databases at audit time. The password pilot and global cutover remain disabled. No password hashes or secret material were read into the audit.
- Finance: 6/6 sampled Mercado Pago observations matched; complete financial cutover not validated.
- No matching auth-export routine discovered in public/private/migration schemas via read-only routine inventory. The remaining auth export must use an existing authorized encrypted path or a reviewed new private procedure.
- Production hostname remains on legacy origin; Cloudflare Pages staging deployment successful. Full database restoration, runtime parity, independent payment/Telegram delivery and production authorization are not certified.
- Live reconciliation source differs from repository version: the existing repository file did not contain the RSA-export block, so the patch was not mirrored into that file. Reconcile reviewed live source before future deployments.
