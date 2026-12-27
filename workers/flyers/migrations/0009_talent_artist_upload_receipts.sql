-- A durable receipt ledger; no existing tracks are changed or deleted.
CREATE TABLE IF NOT EXISTS talent_artist_uploads (
 upload_key TEXT PRIMARY KEY,
 receipt_id TEXT UNIQUE,
 artist_name TEXT NOT NULL,
 artist_key TEXT,
 month_key TEXT NOT NULL,
 state TEXT NOT NULL CHECK (state IN ('legacy','reserved','uploaded','consumed')),
 created_at TEXT NOT NULL,
 uploaded_at TEXT,
 consumed_at TEXT,
 track_id TEXT
);
CREATE INDEX IF NOT EXISTS artist_upload_month_key ON talent_artist_uploads (month_key,artist_key,state);
CREATE UNIQUE INDEX IF NOT EXISTS artist_upload_track_id ON talent_artist_uploads (track_id) WHERE track_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS talent_tracks_created_at_idx ON talent_tracks (created_at);
-- Capture all currently known existing tracks before the Worker changes.
-- Unicode/whitespace name normalization is completed in the Worker before
-- its first quota reservation for that month. Existing songs remain active.
INSERT OR IGNORE INTO talent_artist_uploads (upload_key,receipt_id,artist_name,artist_key,month_key,state,created_at,uploaded_at,consumed_at,track_id)
SELECT 'legacy:' || id,NULL,artist,NULL,substr(created_at,1,7),'legacy',created_at,created_at,created_at,id
FROM talent_tracks
WHERE length(created_at)>=7;
