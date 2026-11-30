# Stream Monitor native OAuth pilot

Uses the official Cloudflare Workers OAuth Provider (pinned 1.4.0). This is an isolated, **not deployed** authorization pilot; the existing Lovable consent and MCP paths must stay intact until replacement parity is demonstrated.

- Separate issuer and resource on staging, one read-only scope, access tokens limited to five minutes, grants limited to ten minutes.
- Native CORE session, explicit test-owner allowlist, fresh premium eligibility, user-bound one-time consent and provider-managed PKCE/redirect validation.
- Dedicated KV namespace OAUTH_KV and D1 consent table. Set binding CORE to native auth and MIGRATION_DB to isolated migration D1. No production secrets or legacy OAuth grants copied.
- Install and lock the isolated dependency, bundle and test in Workers runtime before binding. The protected MCP resource is now wired through OAuthResourceServer in the same Worker. Six read-only tools use tenant-scoped, freshness-gated mirrored D1 data, including incident alerts and historical incident summaries. The three mutation tools, HTTP latency and full historical detail, production entitlement authority and grant management UI remain blockers. The legacy check table currently has no samples in the queried 90-day window; reports explicitly mark latency unavailable instead of inventing a value. Apply mcp-incidents-schema.sql and verify the signed incident snapshot before enabling the two history tools. The independent integration workflow exercises DCR, PKCE, consent, token exchange and tenant isolation on synthetic data; do not claim a pass until CI completes.
- Gate stays off until isolated integration tests pass and explicit pilot deployment is approved. Do not remove the old OAuth route or count it as complete simply because the pilot consent exists.
- Existing grants use the legacy issuer and cannot be silently converted. Plan reauthorization and rollback; preserve original payment and login paths.

Reference: https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/
