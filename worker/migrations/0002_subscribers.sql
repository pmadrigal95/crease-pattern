-- Precrease by email (worker/newsletter.ts). One row per address, and only what sending needs:
-- the address, its language, and whether its owner confirmed it. Both tokens are kept as SHA-256
-- hashes, never as they were mailed. No IP, no user agent. Leaving deletes the row; an address
-- never confirmed is deleted once its link expires.
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  lang TEXT NOT NULL CHECK (lang IN ('en', 'es')),
  unsubscribe_hash TEXT NOT NULL UNIQUE,
  confirm_hash TEXT UNIQUE,
  -- Milliseconds since the epoch, as the Worker reads its clock.
  confirm_expires INTEGER,
  confirmed_at INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
