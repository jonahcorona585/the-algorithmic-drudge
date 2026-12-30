-- Bind the owner's explicit existing approvals to the exact stored audio.
ALTER TABLE gta585_owner_permissions ADD COLUMN upload_key TEXT;
UPDATE gta585_owner_permissions SET upload_key='talent/4c6aed21-847b-4526-8aeb-719a4ad4a10c.mp3' WHERE track_id='b7792089-1beb-42e5-8458-9749513e37f0' AND permission=1;
UPDATE gta585_owner_permissions SET upload_key='talent/3071d382-19c3-406e-8b22-e73e67cfd111.mp3' WHERE track_id='346ff40e-bf77-4b1e-b121-60bfc154a1c3' AND permission=1;
