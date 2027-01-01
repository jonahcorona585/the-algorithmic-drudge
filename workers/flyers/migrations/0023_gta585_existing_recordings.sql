-- Station owner reported verbal permission from the artists on 2027-01-01.
-- Two Theory recordings already have entries. Preserve existing decisions.
WITH recordings(id,upload_key) AS (VALUES
  ('31d02823-5e8d-453d-9800-7b3ed8025d06','talent/8f39405a-0d52-4512-9564-7f60c0352a16.mp3'),
  ('0762de0b-75e1-4eaa-9d62-00db8de17d3c','talent/bc409ba5-b3f6-4242-9039-a491904c08b7.mp3'),
  ('7290f449-edd5-4957-8305-b5b336a2b128','talent/4e22cd5d-3b01-4752-a861-aab044865380.mp3'),
  ('7abfc40a-3879-41e7-adfe-192e572d83cd','talent/87808cdc-a1cf-47dc-baa5-0f6a6e6c989e.mp3'),
  ('e088a78b-f0c8-4710-9225-df2e750e710b','talent/f8b7c9fc-a3f8-48c1-9bbf-c1737c3fdb00.mp3')
)
INSERT INTO gta585_owner_permissions
(track_id, permission, permission_version, permission_at, source, upload_key)
SELECT t.id, 1, 'gta585-airplay-v1', strftime('%Y-%m-%dT%H:%M:%fZ','now'),
       'owner-reported-verbal-artist-permission-2027-01-01', r.upload_key
FROM recordings r JOIN talent_tracks t ON t.id=r.id
WHERE t.public_url='https://585-radio-api.jonahsanchez83.workers.dev/files/' || r.upload_key
ON CONFLICT(track_id) DO NOTHING;
