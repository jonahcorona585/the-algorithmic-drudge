CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'publisher',
  stripe_account_id TEXT UNIQUE,
  card_payments_status TEXT NOT NULL DEFAULT 'unrequested',
  requirements_json TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO users (id, email, role, stripe_account_id, card_payments_status, requirements_json, updated_at)
SELECT id, '', 'publisher', stripe_account_id, card_payments_status, requirements_json, updated_at
FROM publishers
WHERE id = 1;
