-- Explicit, track-specific authorizations; existing recordings default to false.
ALTER TABLE talent_artist_uploads ADD COLUMN gta585_permission INTEGER NOT NULL DEFAULT 0 CHECK (gta585_permission IN (0,1));
ALTER TABLE talent_artist_uploads ADD COLUMN gta585_permission_version TEXT;
ALTER TABLE talent_artist_uploads ADD COLUMN gta585_permission_at TEXT;
CREATE TABLE IF NOT EXISTS gta585_owner_permissions (
 track_id TEXT PRIMARY KEY,
 permission INTEGER NOT NULL CHECK (permission IN (0,1)),
 permission_version TEXT NOT NULL,
 permission_at TEXT NOT NULL,
 source TEXT NOT NULL
);
-- Station owner identified himself as Theory and explicitly approved these two
-- previously uploaded recordings for GTA585 on 2026-12-30. Never match by artist alone.
INSERT INTO gta585_owner_permissions (track_id,permission,permission_version,permission_at,source)
SELECT id,1,'gta585-airplay-v1',strftime('%Y-%m-%dT%H:%M:%fZ','now'),'explicit-owner-authorization-2026-12-30'
FROM talent_tracks
WHERE artist='Theory' AND ((id='b7792089-1beb-42e5-8458-9749513e37f0' AND title='Boss sauce') OR (id='346ff40e-bf77-4b1e-b121-60bfc154a1c3' AND title='Go Away'));
