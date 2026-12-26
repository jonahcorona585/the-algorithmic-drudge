CREATE TABLE IF NOT EXISTS news_reports (
  id TEXT PRIMARY KEY,
  name TEXT,
  contact TEXT,
  category TEXT NOT NULL,
  location TEXT NOT NULL,
  details TEXT NOT NULL,
  evidence_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_news_reports_created ON news_reports(created_at DESC);
