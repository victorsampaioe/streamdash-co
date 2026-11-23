-- Private Cloudflare D1 for Stream Monitor Operational Intelligence.
-- No source/customer credentials, payment details or private DNS lists are stored here.
CREATE TABLE IF NOT EXISTS ops_supplier_status_samples (
 provider_id TEXT NOT NULL CHECK(provider_id IN ('cloudflare','github','mercadopago')),
 bucket_start_ms INTEGER NOT NULL,
 indicator TEXT NOT NULL CHECK(indicator IN ('none','minor','major','critical','unknown')),
 unresolved_count INTEGER NOT NULL DEFAULT 0 CHECK(unresolved_count >= 0),
 checked_at_ms INTEGER NOT NULL,
 observation_error TEXT,
 PRIMARY KEY(provider_id,bucket_start_ms)
);
CREATE INDEX IF NOT EXISTS ops_supplier_recent_idx
 ON ops_supplier_status_samples(checked_at_ms DESC);
CREATE TABLE IF NOT EXISTS ops_heartbeat_jobs (
 job_id TEXT PRIMARY KEY,
 label TEXT NOT NULL,
 expected_interval_minutes INTEGER NOT NULL CHECK(expected_interval_minutes BETWEEN 1 AND 1440),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 last_seen_ms INTEGER,
 last_status TEXT NOT NULL DEFAULT 'not_configured',
 updated_at_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_heartbeat_nonces (
 nonce TEXT PRIMARY KEY,
 job_id TEXT NOT NULL,
 seen_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ops_heartbeat_nonces_time
 ON ops_heartbeat_nonces(seen_ms);
CREATE TABLE IF NOT EXISTS ops_incident_cases (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 external_incident_id TEXT NOT NULL,
 stage TEXT NOT NULL DEFAULT 'detected'
 CHECK(stage IN ('detected','diagnosed','draft_ready','approved','published','recovered')),
 created_at_ms INTEGER NOT NULL,
 updated_at_ms INTEGER NOT NULL,
 confirmed_at_ms INTEGER,
 recovered_at_ms INTEGER,
 UNIQUE(owner_id,external_incident_id)
);
CREATE INDEX IF NOT EXISTS ops_incidents_owner_idx
 ON ops_incident_cases(owner_id,updated_at_ms DESC);
CREATE TABLE IF NOT EXISTS ops_notice_drafts (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 incident_case_id TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('telegram','whatsapp','public_page')),
 content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 2500),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','cancelled')),
 generated_at_ms INTEGER NOT NULL,
 approved_at_ms INTEGER,
 delivery_state TEXT NOT NULL DEFAULT 'not_sent' CHECK(delivery_state='not_sent'),
 FOREIGN KEY(incident_case_id) REFERENCES ops_incident_cases(id)
);
CREATE INDEX IF NOT EXISTS ops_notice_owner_idx ON ops_notice_drafts(owner_id,generated_at_ms DESC);
-- No code path sends approved drafts: a separate future delivery integration must be explicitly authorized and audited.
