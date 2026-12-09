-- Precrease by email, sending (worker/delivery.ts): one row per edition mailed, so each goes out
-- once. `cursor` is the last address a batch reached, in address order: a run that stops halfway
-- (Resend down, a time limit) picks up after it, and nobody gets the same post twice.
CREATE TABLE IF NOT EXISTS newsletter_sends (
  edition TEXT PRIMARY KEY,
  lang TEXT NOT NULL CHECK (lang IN ('en', 'es')),
  cursor TEXT NOT NULL DEFAULT '',
  -- Milliseconds since the epoch, as the Worker reads its clock.
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);
