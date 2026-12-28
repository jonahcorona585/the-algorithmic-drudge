CREATE TABLE IF NOT EXISTS community_posts (id TEXT PRIMARY KEY,nickname TEXT NOT NULL,message TEXT NOT NULL,created_at INTEGER NOT NULL,hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS community_comments (id TEXT PRIMARY KEY,track_id TEXT NOT NULL,nickname TEXT NOT NULL,message TEXT NOT NULL,created_at INTEGER NOT NULL,hidden INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS community_comments_track ON community_comments(track_id,created_at);
CREATE TABLE IF NOT EXISTS community_rate (actor TEXT NOT NULL,minute INTEGER NOT NULL,hits INTEGER NOT NULL,PRIMARY KEY(actor,minute));
CREATE TABLE IF NOT EXISTS community_requests (track_id TEXT NOT NULL,actor TEXT NOT NULL,created_at INTEGER NOT NULL,queued INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(track_id,actor));
CREATE TABLE IF NOT EXISTS community_queue (sequence INTEGER PRIMARY KEY AUTOINCREMENT,track_id TEXT NOT NULL UNIQUE,qualified_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_oauth(state_hash TEXT PRIMARY KEY,provider TEXT NOT NULL,verifier TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_exchanges(code_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,nickname TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,nickname TEXT NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS park_pending (user_id TEXT PRIMARY KEY, photo_url TEXT NOT NULL, provider TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS park_avatars (user_id TEXT PRIMARY KEY, avatar_id TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, photo TEXT NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0, personality TEXT NOT NULL DEFAULT 'listener', ability TEXT NOT NULL DEFAULT 'stationary character', appearance_seed TEXT NOT NULL DEFAULT '');
