-- Private staging snapshot: owner IDs are used only for session-scoped projection.
CREATE TABLE IF NOT EXISTS migration_ranking_snapshot (
 id INTEGER PRIMARY KEY CHECK(id=1),
 source_time_ms INTEGER NOT NULL,
 iptv_json TEXT NOT NULL CHECK(json_valid(iptv_json) AND json_type(iptv_json)='array'),
 stability_json TEXT NOT NULL CHECK(json_valid(stability_json) AND json_type(stability_json)='array')
);
