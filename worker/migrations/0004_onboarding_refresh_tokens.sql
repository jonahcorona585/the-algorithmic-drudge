CREATE TABLE IF NOT EXISTS onboarding_refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_onboarding_refresh_expiry ON onboarding_refresh_tokens(expires_at);
