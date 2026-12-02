-- Published-only page snapshots served by the staging gateway (additive, idempotent).
CREATE TABLE IF NOT EXISTS migration_public_snapshots (
  snapshot_key TEXT PRIMARY KEY CHECK(length(snapshot_key) BETWEEN 1 AND 100),
  source_time_ms INTEGER NOT NULL,
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json))
);
