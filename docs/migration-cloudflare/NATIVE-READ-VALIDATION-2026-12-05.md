# Validation — 2026-12-05
- Existing GitHub quality checks pass, Cloudflare browser inventory: 10 routes and one global entry still reach the old SDK before this commit.
- Native video route auth now uses the shared admin guard. The video generation RPCs still require migration; the tool remains blocked by the native outlet.
- Raffle and Radar administrative native reads now have visible staging links and are allowed by the native outlet; the APIs still need deployment with the required D1 bindings. Raffle mutations remain disabled. No production publication.
- Old OAuth consent and MCP depend on the old OAuth issuer; do not simulate successful OAuth consent or tokens. Need native OAuth issuer and revocation support or deliberate retirement approved by the owner.
- Public status/page snapshots differ in contract from legacy server status and reseller landing. Do not substitute one for another or disclose private DNS fields.
- Do not infer production readiness from browser SDK counts; server access, auth, checkout, wallet, subscriptions, notifications, generation, and cutover checks must pass separately.
