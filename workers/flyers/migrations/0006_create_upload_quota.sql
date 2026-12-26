CREATE TABLE IF NOT EXISTS upload_quota (
 id INTEGER PRIMARY KEY CHECK (id = 1),
 stored_bytes INTEGER NOT NULL DEFAULT 0,
 write_count INTEGER NOT NULL DEFAULT 0,
 blocked_until TEXT,
 limit_reached_at TEXT
);
INSERT OR IGNORE INTO upload_quota (id, stored_bytes, write_count, blocked_until, limit_reached_at)
VALUES (1, 0, 0, NULL, NULL);
