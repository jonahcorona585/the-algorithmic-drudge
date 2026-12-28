ALTER TABLE radio_media_ads ADD COLUMN placement TEXT NOT NULL DEFAULT 'platform' CHECK(placement IN ('platform','cloud'));
CREATE INDEX IF NOT EXISTS radio_media_cloud_slots ON radio_media_ads(placement,state,expires_at);
