CREATE TABLE IF NOT EXISTS talent_tracks (
 id TEXT PRIMARY KEY,
 artist TEXT NOT NULL,
 title TEXT NOT NULL,
 genre TEXT NOT NULL DEFAULT 'Independent',
 public_url TEXT NOT NULL,
 play_count INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS talent_tracks_created ON talent_tracks(created_at DESC);
