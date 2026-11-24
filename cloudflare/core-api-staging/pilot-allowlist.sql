-- Staging only. Populate the allowlist administratively after verifying account ownership.
CREATE TABLE IF NOT EXISTS migration_auth_pilot_allowlist (user_id TEXT PRIMARY KEY NOT NULL);
