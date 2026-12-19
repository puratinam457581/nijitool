CREATE TABLE IF NOT EXISTS deck_sync_sessions (
  token_hash TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS deck_sync_sessions_expires_at ON deck_sync_sessions(expires_at);
