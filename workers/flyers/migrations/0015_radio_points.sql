CREATE TABLE IF NOT EXISTS radio_members (
 actor_key TEXT PRIMARY KEY, avatar_id TEXT NOT NULL, nickname TEXT NOT NULL,
 appearance_seed TEXT NOT NULL DEFAULT '', points INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS radio_point_events (
 event_key TEXT PRIMARY KEY, actor_key TEXT NOT NULL, kind TEXT NOT NULL,
 delta INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS radio_point_actor_kind ON radio_point_events(actor_key,kind,created_at);
CREATE TRIGGER IF NOT EXISTS radio_points_add AFTER INSERT ON radio_point_events
BEGIN
 UPDATE radio_members SET points=points+NEW.delta WHERE actor_key=NEW.actor_key;
END;
CREATE TABLE IF NOT EXISTS radio_track_avatars (
 track_id TEXT PRIMARY KEY, avatar_id TEXT NOT NULL, nickname TEXT NOT NULL, appearance_seed TEXT NOT NULL
);
