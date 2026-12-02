-- Administrative publication is distinct from legal authorization. No certificate is fabricated.
ALTER TABLE raffle_drafts ADD COLUMN cover_image TEXT NOT NULL DEFAULT '' CHECK(length(cover_image)<=180000 AND (cover_image='' OR substr(cover_image,1,23)='data:image/jpeg;base64,'));
CREATE TABLE IF NOT EXISTS raffle_publications (
 draft_id TEXT PRIMARY KEY REFERENCES raffle_drafts(id),
 published_by TEXT NOT NULL,
 published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 cancelled_at TEXT
);
CREATE TABLE IF NOT EXISTS raffle_confirmations (
 id TEXT PRIMARY KEY,
 draft_id TEXT NOT NULL REFERENCES raffle_publications(draft_id),
 user_id TEXT NOT NULL,
 confirmed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(draft_id,user_id)
);
CREATE TRIGGER IF NOT EXISTS raffle_confirmation_window BEFORE INSERT ON raffle_confirmations
WHEN NOT EXISTS(SELECT 1 FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id
 WHERE d.id=NEW.draft_id AND p.cancelled_at IS NULL AND julianday(p.published_at)<=julianday('now')
 AND julianday(d.opens_at)<=julianday('now') AND julianday('now')<julianday(d.closes_at))
BEGIN SELECT RAISE(ABORT,'raffle_not_open'); END;
