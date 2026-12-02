CREATE TABLE IF NOT EXISTS raffle_results (
 draft_id TEXT PRIMARY KEY REFERENCES raffle_publications(draft_id),
 confirmation_id TEXT NOT NULL REFERENCES raffle_confirmations(id),
 winner_display_name TEXT NOT NULL CHECK(length(trim(winner_display_name)) BETWEEN 1 AND 100),
 participant_count INTEGER NOT NULL CHECK(participant_count>0),
 recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 recorded_by TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS raffle_result_guard BEFORE INSERT ON raffle_results
WHEN NOT EXISTS(
 SELECT 1 FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id
 JOIN raffle_confirmations e ON e.draft_id=d.id AND e.id=NEW.confirmation_id
 WHERE d.id=NEW.draft_id AND p.cancelled_at IS NULL AND julianday(d.draw_at)<=julianday('now')
 AND NEW.participant_count=(SELECT count(*) FROM raffle_confirmations WHERE draft_id=d.id)
)
BEGIN SELECT RAISE(ABORT,'raffle_result_invalid'); END;
CREATE TRIGGER IF NOT EXISTS raffle_result_no_update BEFORE UPDATE ON raffle_results
BEGIN SELECT RAISE(ABORT,'raffle_result_immutable'); END;
CREATE TRIGGER IF NOT EXISTS raffle_result_no_delete BEFORE DELETE ON raffle_results
BEGIN SELECT RAISE(ABORT,'raffle_result_immutable'); END;
CREATE TRIGGER IF NOT EXISTS raffle_result_no_cancel BEFORE UPDATE OF cancelled_at ON raffle_publications
WHEN NEW.cancelled_at IS NOT NULL AND EXISTS(SELECT 1 FROM raffle_results WHERE draft_id=NEW.draft_id)
BEGIN SELECT RAISE(ABORT,'raffle_already_drawn'); END;
