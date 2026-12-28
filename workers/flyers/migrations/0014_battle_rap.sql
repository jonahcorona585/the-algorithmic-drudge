CREATE TABLE IF NOT EXISTS battle_config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rap_battles (
 id TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('open','voting','finished','cancelled')),
 a_actor TEXT NOT NULL, a_avatar TEXT NOT NULL, a_name TEXT NOT NULL, a_ip TEXT NOT NULL, a_key TEXT,
 target_avatar TEXT, target_name TEXT,
 b_actor TEXT, b_avatar TEXT, b_name TEXT, b_ip TEXT, b_key TEXT,
 created_at INTEGER NOT NULL, starts_at INTEGER, ends_at INTEGER, round INTEGER NOT NULL DEFAULT 1,
 winner TEXT CHECK(winner IN ('a','b'))
);
CREATE INDEX IF NOT EXISTS rap_battles_state_time ON rap_battles(state, created_at DESC);
CREATE INDEX IF NOT EXISTS rap_battles_owner ON rap_battles(a_actor, state);
CREATE TABLE IF NOT EXISTS rap_battle_votes (
 battle_id TEXT NOT NULL, round INTEGER NOT NULL, voter TEXT NOT NULL,
 choice TEXT NOT NULL CHECK(choice IN ('a','b')), created_at INTEGER NOT NULL,
 PRIMARY KEY(battle_id, round, voter)
);
