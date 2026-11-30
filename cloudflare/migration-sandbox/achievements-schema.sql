CREATE TABLE IF NOT EXISTS migration_achievement_snapshot (
 id INTEGER PRIMARY KEY CHECK(id=1),source_time_ms INTEGER NOT NULL,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json) AND json_type(snapshot_json)='object')
);
-- Staging-only evaluation records and notification intent. No actual Telegram dispatch.
CREATE TABLE IF NOT EXISTS migration_achievement_pilot_grants (
 user_id TEXT NOT NULL,achievement_code TEXT NOT NULL,server_key TEXT NOT NULL,
 unlocked_at TEXT NOT NULL,notification_state TEXT NOT NULL DEFAULT 'staged' CHECK(notification_state='staged'),
 PRIMARY KEY(user_id,achievement_code,server_key)
);
