CREATE TABLE IF NOT EXISTS radio_media_ads(
 id TEXT PRIMARY KEY,
 kind TEXT NOT NULL CHECK(kind IN ('image','video','design')),
 sponsor TEXT NOT NULL,
 contact TEXT NOT NULL,
 caption TEXT NOT NULL,
 target_url TEXT,
 asset_key TEXT,
 asset_mime TEXT,
 asset_bytes INTEGER NOT NULL DEFAULT 0,
 duration_seconds REAL,
 receipt_hash TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','active','design_review','rejected','expired')),
 created_at INTEGER NOT NULL,
 approved_at INTEGER,
 expires_at INTEGER,
 last_order_id TEXT,
 deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS radio_media_orders(
 id TEXT PRIMARY KEY,
 ad_id TEXT NOT NULL,
 purpose TEXT NOT NULL CHECK(purpose IN ('initial','renewal')),
 amount_cents INTEGER NOT NULL,
 reference TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'awaiting' CHECK(status IN ('awaiting','claimed','approved','rejected')),
 created_at INTEGER NOT NULL,
 claimed_at INTEGER,
 payment_method TEXT CHECK(payment_method IN ('cashapp','stripe')),
 decided_at INTEGER
);
CREATE INDEX IF NOT EXISTS radio_media_ad_expiry ON radio_media_ads(state,expires_at);
CREATE INDEX IF NOT EXISTS radio_media_ad_contact ON radio_media_ads(contact,created_at);
CREATE INDEX IF NOT EXISTS radio_media_order_ad ON radio_media_orders(ad_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS radio_media_pending_order ON radio_media_orders(ad_id) WHERE status IN ('awaiting','claimed');
