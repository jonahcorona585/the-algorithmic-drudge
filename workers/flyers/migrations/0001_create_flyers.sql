CREATE TABLE IF NOT EXISTS flyers (
 id TEXT PRIMARY KEY,
 business_name TEXT NOT NULL,
 email TEXT NOT NULL,
 title TEXT NOT NULL,
 description TEXT NOT NULL,
 venue TEXT NOT NULL,
 start_at TEXT NOT NULL,
 end_at TEXT NOT NULL,
 event_url TEXT,
 image_url TEXT,
 status TEXT NOT NULL CHECK(status IN ('pending','paid','checkout_error','refunded','removed')),
 checkout_session_id TEXT UNIQUE,
 created_at TEXT NOT NULL,
 paid_at TEXT
);
CREATE INDEX IF NOT EXISTS flyers_public_dates ON flyers(status,end_at,start_at);
CREATE INDEX IF NOT EXISTS flyers_checkout_session ON flyers(checkout_session_id);
