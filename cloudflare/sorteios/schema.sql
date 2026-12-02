CREATE TABLE IF NOT EXISTS raffle_drafts (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 3 AND 120),
 prize TEXT NOT NULL CHECK(length(prize) BETWEEN 3 AND 200),
 description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=2000),
 opens_at TEXT NOT NULL,
 closes_at TEXT NOT NULL,
 draw_at TEXT NOT NULL,
 regulation TEXT NOT NULL DEFAULT '' CHECK(length(regulation)<=10000),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status='draft'),
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 CHECK(opens_at<closes_at AND closes_at<=draw_at)
);
CREATE INDEX IF NOT EXISTS raffle_drafts_created ON raffle_drafts(created_at DESC);
