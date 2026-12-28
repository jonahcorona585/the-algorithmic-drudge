CREATE TABLE IF NOT EXISTS radio_scene_watchers (user_id TEXT PRIMARY KEY, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS radio_scene_events (
 id TEXT PRIMARY KEY, host_id TEXT NOT NULL, host_name TEXT NOT NULL, title TEXT NOT NULL,
 description TEXT NOT NULL, scene_id TEXT NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
 tracks_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, cancelled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS radio_events_time ON radio_scene_events(cancelled,ends_at,starts_at);
CREATE INDEX IF NOT EXISTS radio_events_host ON radio_scene_events(host_id,created_at);
CREATE TABLE IF NOT EXISTS radio_scene_event_rsvps (
 event_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(event_id,user_id)
);
