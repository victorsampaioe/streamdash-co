-- Monitor brain tables in streammonitor-dns-core (applied 2026-12-10).
ALTER TABLE edge_http_samples ADD COLUMN error TEXT;
CREATE TABLE IF NOT EXISTS brain_state(server_id TEXT PRIMARY KEY, status TEXT NOT NULL, checked_at_ms INTEGER, http_status INTEGER, latency_ms INTEGER, error TEXT,
  last_success_ms INTEGER, last_failure_ms INTEGER, last_change_ms INTEGER, incident_id INTEGER, updated_at_ms INTEGER NOT NULL, incident_started_ms INTEGER);
CREATE TABLE IF NOT EXISTS brain_incidents(id INTEGER PRIMARY KEY AUTOINCREMENT, server_id TEXT NOT NULL, started_at_ms INTEGER NOT NULL, ended_at_ms INTEGER, reason TEXT);
CREATE INDEX IF NOT EXISTS brain_incidents_open ON brain_incidents(server_id, ended_at_ms);
CREATE TABLE IF NOT EXISTS brain_runs(id INTEGER PRIMARY KEY AUTOINCREMENT, at_ms INTEGER NOT NULL, summary TEXT NOT NULL);
