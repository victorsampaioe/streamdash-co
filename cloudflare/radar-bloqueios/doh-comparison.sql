-- Supplemental DNS comparison for Radar Inteligente DNS.
-- Private only: provider details must NEVER appear in reseller JSON.
-- This does not change radar_states, radar_evidence or radar_outbox.
CREATE TABLE IF NOT EXISTS radar_doh_checks (
  server_id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  host TEXT NOT NULL,
  checked_at_ms INTEGER NOT NULL,
  verdict TEXT NOT NULL CHECK(verdict IN('responding','different','not_found','inconclusive')),
  providers_json TEXT NOT NULL CHECK(json_valid(providers_json))
);
CREATE INDEX IF NOT EXISTS idx_radar_doh_checks_owner_time
  ON radar_doh_checks(owner_id,checked_at_ms DESC);
CREATE TABLE IF NOT EXISTS radar_doh_throttle (
  server_id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  next_allowed_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS radar_doh_budget (
  bucket TEXT PRIMARY KEY NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0 CHECK(uses>=0),
  updated_ms INTEGER NOT NULL
);
