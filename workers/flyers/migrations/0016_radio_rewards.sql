CREATE TABLE IF NOT EXISTS radio_reward_redemptions (
 id TEXT PRIMARY KEY, actor_key TEXT NOT NULL, kind TEXT NOT NULL,
 item TEXT NOT NULL, cost INTEGER NOT NULL, payout INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS radio_reward_owned ON radio_reward_redemptions(actor_key,item) WHERE kind='item';
CREATE INDEX IF NOT EXISTS radio_reward_history ON radio_reward_redemptions(actor_key,created_at);
CREATE TABLE IF NOT EXISTS radio_reward_equips (
 actor_key TEXT PRIMARY KEY, frame TEXT NOT NULL DEFAULT '',
 bubble TEXT NOT NULL DEFAULT '', badge TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS radio_private_avatar (
 id TEXT PRIMARY KEY, owner_key TEXT NOT NULL UNIQUE, object_key TEXT NOT NULL, settings TEXT NOT NULL
);
