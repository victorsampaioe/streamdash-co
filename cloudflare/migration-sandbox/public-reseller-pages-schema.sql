-- Read-only public snapshot. Never put private reseller settings here.
CREATE TABLE IF NOT EXISTS migration_public_reseller_pages (
 id INTEGER PRIMARY KEY CHECK(id=1),
 source_time_ms INTEGER NOT NULL,
 rows_json TEXT NOT NULL CHECK(json_valid(rows_json) AND json_type(rows_json)='array')
);
