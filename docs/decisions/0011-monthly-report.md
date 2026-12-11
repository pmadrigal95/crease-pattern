# 0011 · A monthly report by email

Status: accepted · 2026-12-11

## Context

The site's numbers live in three places: Cloudflare Web Analytics (traffic), D1's `post_stats`
(each Precrease post's views, reads to the end and "this helped") and D1's `subscribers` (the
newsletter). Reading them meant three dashboards and a SQL console. Pablo wants one email a month
that answers how the site and Precrease did.

## Decision

- **One email on the 1st, to Pablo only.** From 14:00 UTC (8:00 in Costa Rica) the hourly run
  (`wrangler.jsonc`, triggers) mails the month before, once (`reports_sent`). A failed send is
  tried again the next hour. `worker/report.ts` builds it, `worker/email/report.ts` writes it, in
  Spanish, on the newsletter's paper, without a signature.
- **Months from snapshots.** `post_stats` only adds up, so the first run on the 1st keeps each
  post's totals (`stats_snapshots`), and a month is the next snapshot minus its own. A snapshot is
  taken only on the 1st, so one taken later can't pass for a month's start; a month without one
  is reported from the start and says so. Counts that went down (a reset) start the month from 0.
- **Shares counted like the rest.** Using a post's share sheet (a network, Copy, or the system
  menu) adds one to `post_stats.shared`, once per page: event `share` on `/api/stats`, with the
  same limits as views and reads (ADR 0007). Where it was shared to is not kept.
- **Who left, as a number.** Leaving still deletes the address (ADR 0010); the only trace is a
  count per month (`newsletter_months`).
- **Traffic from Web Analytics' GraphQL API**, with a token that may only read account analytics
  (`CF_ANALYTICS_TOKEN`, plus `CF_ACCOUNT_ID` and `CF_WEB_ANALYTICS_SITE_TAG`, all Worker
  secrets). Visits, page views, top pages, referrer hosts, countries, devices and Core Web Vitals
  at p75. If the API fails, the email still goes, and says why.
- **A test route.** `GET /api/report` shows this month so far as the email would; `POST` mails it
  with "Prueba" in the subject. Neither keeps a snapshot or marks a month sent. Both need
  `Authorization: Bearer <REPORT_KEY>`; without `REPORT_KEY`, `REPORT_TO` and `RESEND_API_KEY` the
  route answers 404 and the hourly run sends nothing.

## Not included

- **Numbers inside each social network** (LinkedIn, Instagram, TikTok, Facebook): their APIs need
  reviewed apps and tokens that expire. The report shows how many visits each network sends.
- **Newsletter opens and clicks:** they need tracking pixels and rewritten links, which the
  newsletter doesn't use (ADR 0010).

## Setup, once

1. `pnpm exec wrangler d1 migrations apply crease-pattern-readers --remote` (adds
   `0004_monthly_report.sql`).
2. A Cloudflare API token with only **Account › Account Analytics › Read**, then
   `pnpm exec wrangler secret put CF_ANALYTICS_TOKEN`, and the same for `CF_ACCOUNT_ID`,
   `CF_WEB_ANALYTICS_SITE_TAG` (Web Analytics › the site), `REPORT_TO` and `REPORT_KEY` (any long
   random string).
3. `curl -X POST -H "Authorization: Bearer <REPORT_KEY>" https://pablomadrigal.dev/api/report`
   mails a test.
