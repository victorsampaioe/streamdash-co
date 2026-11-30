# Stream Monitor native OAuth pilot

Uses the official Cloudflare Workers OAuth Provider (pinned 1.4.0). This is an isolated, **not deployed** authorization pilot; the existing Lovable consent and MCP paths must stay intact until replacement parity is demonstrated.

- Separate issuer and resource on staging, one read-only scope, no refresh tokens in this pilot.
- Native CORE session, explicit test-owner allowlist, fresh premium eligibility, user-bound one-time consent and provider-managed PKCE/redirect validation.
- Dedicated KV namespace OAUTH_KV and D1 consent table. Set binding CORE to native auth and MIGRATION_DB to isolated migration D1. No production secrets or legacy OAuth grants copied.
- Install and lock the isolated dependency, bundle and test in Workers runtime before binding. Implement protected MCP resource using OAuthResourceServer and authenticated grant validation, including tenant ownership, live subscription checks, revoke/list grants and all original nine tools. Verify the actual provider API types and integration end-to-end.
- Gate stays off until the MCP resource exists. Do not remove the old OAuth route or count it as complete simply because the pilot consent exists.
- Existing grants use the legacy issuer and cannot be silently converted. Plan reauthorization and rollback; preserve original payment and login paths.

Reference: https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/
