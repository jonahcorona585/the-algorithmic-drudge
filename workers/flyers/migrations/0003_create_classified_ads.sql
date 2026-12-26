CREATE TABLE IF NOT EXISTS classified_ads (
 id TEXT PRIMARY KEY,
 category TEXT NOT NULL CHECK(category IN ('jobs','for-sale','lost-found','services','housing','community')),
 title TEXT NOT NULL,
 description TEXT NOT NULL,
 price TEXT,
 location TEXT NOT NULL,
 contact_name TEXT NOT NULL,
 contact_email TEXT,
 contact_phone TEXT,
 status TEXT NOT NULL CHECK(status IN ('published','removed')),
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS classified_ads_public_expiry ON classified_ads(status,expires_at,created_at);
CREATE INDEX IF NOT EXISTS classified_ads_category_expiry ON classified_ads(category,status,expires_at);
