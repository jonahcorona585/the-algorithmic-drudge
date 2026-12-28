CREATE TABLE IF NOT EXISTS radio_email_accounts (
 email_key TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL,
 salt TEXT NOT NULL, verifier TEXT NOT NULL, recovery_hash TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS radio_social_links (
 provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL,
 PRIMARY KEY(provider,subject), UNIQUE(provider,user_id)
);
CREATE TABLE IF NOT EXISTS radio_auth_link_tickets (
 ticket_hash TEXT PRIMARY KEY, provider TEXT NOT NULL, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS radio_auth_pending_links (
 state_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS radio_auth_rate (
 bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS radio_avatar_publications (
 owner_key TEXT PRIMARY KEY, variant TEXT NOT NULL, pose TEXT NOT NULL, version INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS radio_battle_ready (
 user_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1))
);
CREATE TABLE IF NOT EXISTS community_sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,nickname TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_oauth (state_hash TEXT PRIMARY KEY,provider TEXT NOT NULL,verifier TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_exchanges (code_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,nickname TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_rate (actor TEXT NOT NULL,minute INTEGER NOT NULL,hits INTEGER NOT NULL,PRIMARY KEY(actor,minute));
CREATE INDEX IF NOT EXISTS radio_sessions_user ON community_sessions(user_id);
CREATE TABLE IF NOT EXISTS radio_user_avatars (
 user_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1))
);
CREATE TABLE IF NOT EXISTS radio_user_avatar_views (
 user_id TEXT NOT NULL, view TEXT NOT NULL, object_key TEXT NOT NULL UNIQUE,
 version TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, bytes INTEGER NOT NULL,
 PRIMARY KEY(user_id,view)
);
