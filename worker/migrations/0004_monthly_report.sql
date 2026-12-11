-- The monthly report (worker/report.ts, ADR 0011). Totals only, like every table here: nothing
-- per visitor, per reader or per address.

-- "Shared": how often a post's share sheet was used (worker/stats.ts, event "share").
ALTER TABLE post_stats ADD COLUMN shared INTEGER NOT NULL DEFAULT 0;

-- Each post's totals as they stood when a month began (UTC). A month's numbers are the next
-- month's snapshot minus this one, since post_stats only ever adds up.
CREATE TABLE IF NOT EXISTS stats_snapshots (
  month TEXT NOT NULL,
  slug TEXT NOT NULL,
  views INTEGER NOT NULL,
  reads INTEGER NOT NULL,
  helped INTEGER NOT NULL,
  shared INTEGER NOT NULL,
  PRIMARY KEY (month, slug)
);

-- Which months have a snapshot, so a month with no posts yet still counts as taken.
-- Milliseconds since the epoch, as the Worker reads its clock.
CREATE TABLE IF NOT EXISTS snapshot_months (
  month TEXT PRIMARY KEY,
  taken_at INTEGER NOT NULL
);

-- How many addresses left the newsletter each month. Leaving deletes the address
-- (worker/newsletter.ts), so this count is all that remains of it.
CREATE TABLE IF NOT EXISTS newsletter_months (
  month TEXT PRIMARY KEY,
  left_count INTEGER NOT NULL DEFAULT 0
);

-- Which months' reports went out, so each is mailed once.
CREATE TABLE IF NOT EXISTS reports_sent (
  month TEXT PRIMARY KEY,
  sent_at INTEGER NOT NULL
);
