ALTER TABLE rap_battles ADD COLUMN accepted_at INTEGER;
ALTER TABLE rap_battles ADD COLUMN submit_until INTEGER;
ALTER TABLE rap_battles ADD COLUMN a_submitted_at INTEGER;
ALTER TABLE rap_battles ADD COLUMN b_submitted_at INTEGER;
ALTER TABLE rap_battles ADD COLUMN celebrate_until INTEGER;
ALTER TABLE rap_battles ADD COLUMN result_reason TEXT;
UPDATE rap_battles SET a_submitted_at=created_at WHERE a_key IS NOT NULL;
UPDATE rap_battles SET b_submitted_at=COALESCE(starts_at,created_at) WHERE b_key IS NOT NULL;
UPDATE rap_battles SET accepted_at=COALESCE(starts_at,created_at),submit_until=COALESCE(starts_at,created_at) WHERE state='voting';
CREATE TABLE IF NOT EXISTS radio_flex_credits (
 event_id TEXT PRIMARY KEY, actor_key TEXT NOT NULL, amount INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS radio_flex_credit_actor ON radio_flex_credits(actor_key);
CREATE TABLE IF NOT EXISTS radio_flex_events (
 id TEXT PRIMARY KEY, actor_key TEXT NOT NULL, avatar_id TEXT NOT NULL, scene_id TEXT NOT NULL,
 effect TEXT NOT NULL, target_avatar TEXT, cost INTEGER NOT NULL, started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS radio_flex_event_actor ON radio_flex_events(actor_key,started_at);
CREATE INDEX IF NOT EXISTS radio_flex_event_scene ON radio_flex_events(scene_id,ends_at);
CREATE TABLE IF NOT EXISTS radio_flex_preferences (user_id TEXT PRIMARY KEY,allow_taps INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS radio_flex_presence (user_id TEXT PRIMARY KEY,scene_id TEXT NOT NULL,seen_at INTEGER NOT NULL);
ALTER TABLE radio_flex_events ADD COLUMN request_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS radio_flex_request ON radio_flex_events(actor_key,request_key);
CREATE TABLE IF NOT EXISTS radio_scene_placements (
 user_id TEXT PRIMARY KEY, scene_id TEXT NOT NULL, slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 12),
 pose TEXT NOT NULL CHECK(pose IN ('stand','seat')), seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS radio_scene_slots ON radio_scene_placements(scene_id,slot,seen_at);
