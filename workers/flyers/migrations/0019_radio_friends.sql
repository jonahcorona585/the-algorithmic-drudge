CREATE TABLE IF NOT EXISTS radio_follows (
 user_id TEXT NOT NULL, target_user_id TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,target_user_id), CHECK(user_id<>target_user_id)
);
CREATE INDEX IF NOT EXISTS radio_follows_target ON radio_follows(target_user_id,user_id);
CREATE TABLE IF NOT EXISTS radio_friend_preferences (
 user_id TEXT PRIMARY KEY, share_scene INTEGER NOT NULL DEFAULT 0 CHECK(share_scene IN (0,1))
);
