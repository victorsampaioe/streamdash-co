-- Release requires an independently reviewed certificate and approved rules.
CREATE TABLE IF NOT EXISTS raffle_approvals (
 draft_id TEXT PRIMARY KEY REFERENCES raffle_drafts(id),
 certificate TEXT NOT NULL CHECK(length(trim(certificate)) BETWEEN 5 AND 100),
 approved_rules TEXT NOT NULL CHECK(length(trim(approved_rules)) BETWEEN 20 AND 10000),
 approved_method TEXT NOT NULL CHECK(length(trim(approved_method)) BETWEEN 10 AND 2000),
 reviewed_at TEXT NOT NULL,
 reviewed_by TEXT NOT NULL,
 published_at TEXT NOT NULL,
 revoked_at TEXT
);
CREATE TABLE IF NOT EXISTS raffle_entries (
 id TEXT PRIMARY KEY,
 draft_id TEXT NOT NULL REFERENCES raffle_approvals(draft_id),
 user_id TEXT NOT NULL,
 confirmed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(draft_id,user_id)
);
CREATE INDEX IF NOT EXISTS raffle_entries_campaign ON raffle_entries(draft_id);
CREATE TRIGGER IF NOT EXISTS raffle_entry_open_guard BEFORE INSERT ON raffle_entries
WHEN NOT EXISTS(
 SELECT 1 FROM raffle_drafts d JOIN raffle_approvals a ON a.draft_id=d.id
 WHERE d.id=NEW.draft_id AND a.revoked_at IS NULL
 AND julianday(a.published_at)<=julianday('now')
 AND julianday(d.opens_at)<=julianday('now')
 AND julianday('now')<julianday(d.closes_at)
)
BEGIN SELECT RAISE(ABORT,'raffle_not_open'); END;
