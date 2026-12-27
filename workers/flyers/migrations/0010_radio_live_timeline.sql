-- Schedule metadata only; no changes to existing tracks or votes.
CREATE TABLE IF NOT EXISTS radio_track_durations (
 track_id TEXT PRIMARY KEY,
 duration_seconds REAL,
 checked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS radio_live_schedule (
 id INTEGER PRIMARY KEY CHECK(id=1),
 epoch_ms INTEGER NOT NULL,
 tracks_json TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1
);
