-- Preserve existing stored-byte and write counters. The Worker initializes
-- the first UTC month using tracked stored bytes as a conservative seed.
ALTER TABLE upload_quota ADD COLUMN month_key TEXT;
ALTER TABLE upload_quota ADD COLUMN monthly_uploaded_bytes INTEGER NOT NULL DEFAULT 0 CHECK (monthly_uploaded_bytes >= 0);
