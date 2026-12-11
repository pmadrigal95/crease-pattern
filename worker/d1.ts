/**
 * The Worker's stores on D1: reader counts (worker/stats.ts), subscribers (worker/newsletter.ts),
 * what has been mailed (worker/delivery.ts) and the monthly report (worker/report.ts).
 * Cloudflare's types are written out here, only the parts used, to avoid a types package. tests/unit/newsletter-d1.test.ts runs this SQL against SQLite.
 */
import type { DeliveryStore } from './delivery';
import type { Lang, SubscriberStore } from './newsletter';
import type { PostTotals, ReportStore } from './report';
import { COLUMN, type CountStore, type Counts } from './stats';

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1Database {
  prepare(query: string): D1Statement;
}

export const d1Counts = (db: D1Database): CountStore => ({
  async get(slug) {
    const row = await db
      .prepare('SELECT views, reads, helped, shared FROM post_stats WHERE slug = ?')
      .bind(slug)
      .first<Counts>();
    return row ?? { views: 0, reads: 0, helped: 0, shared: 0 };
  },
  async add(slug, event) {
    const column = COLUMN[event];
    await db
      .prepare(
        `INSERT INTO post_stats (slug, ${column}) VALUES (?, 1)
         ON CONFLICT (slug) DO UPDATE SET ${column} = ${column} + 1, updated_at = CURRENT_TIMESTAMP`,
      )
      .bind(slug)
      .run();
  },
});

interface SubscriberRow {
  email: string;
  lang: Lang;
  confirmed_at: number | null;
  confirm_expires: number | null;
}

export const d1Subscribers = (db: D1Database): SubscriberStore => ({
  async find(email) {
    const row = await db
      .prepare('SELECT email, lang, confirmed_at, confirm_expires FROM subscribers WHERE email = ?')
      .bind(email)
      .first<SubscriberRow>();
    if (!row) return null;
    return {
      email: row.email,
      lang: row.lang,
      confirmed: row.confirmed_at !== null,
      confirmExpires: row.confirm_expires,
    };
  },
  async savePending({ email, lang, confirmHash, confirmExpires, unsubscribeHash }) {
    await db
      .prepare(
        `INSERT INTO subscribers (email, lang, confirm_hash, confirm_expires, unsubscribe_hash)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (email) DO UPDATE SET lang = excluded.lang, confirm_hash = excluded.confirm_hash,
           confirm_expires = excluded.confirm_expires
         WHERE subscribers.confirmed_at IS NULL`,
      )
      .bind(email, lang, confirmHash, confirmExpires, unsubscribeHash)
      .run();
  },
  async confirm(confirmHash, now) {
    const row = await db
      .prepare(
        `UPDATE subscribers SET confirmed_at = ?, confirm_hash = NULL, confirm_expires = NULL
         WHERE confirm_hash = ? AND confirm_expires > ? RETURNING lang`,
      )
      .bind(now, confirmHash, now)
      .first<{ lang: Lang }>();
    return row?.lang ?? null;
  },
  async remove(unsubscribeHash) {
    const row = await db
      .prepare('DELETE FROM subscribers WHERE unsubscribe_hash = ? RETURNING lang')
      .bind(unsubscribeHash)
      .first<{ lang: Lang }>();
    // The monthly report's count of who left (ADR 0011): a number per month, no address.
    if (row)
      await db
        .prepare(
          `INSERT INTO newsletter_months (month, left_count) VALUES (strftime('%Y-%m', 'now'), 1)
           ON CONFLICT (month) DO UPDATE SET left_count = left_count + 1`,
        )
        .run();
    return row?.lang ?? null;
  },
  async setLang(unsubscribeHash, lang) {
    await db
      .prepare('UPDATE subscribers SET lang = ? WHERE unsubscribe_hash = ? AND confirmed_at IS NOT NULL')
      .bind(lang, unsubscribeHash)
      .run();
  },
  async purgeExpired(now) {
    await db
      .prepare('DELETE FROM subscribers WHERE confirmed_at IS NULL AND confirm_expires <= ?')
      .bind(now)
      .run();
  },
});

export const d1Deliveries = (db: D1Database): DeliveryStore => ({
  async begin(edition, lang, now) {
    await db
      .prepare(
        'INSERT INTO newsletter_sends (edition, lang, started_at) VALUES (?, ?, ?) ON CONFLICT (edition) DO NOTHING',
      )
      .bind(edition, lang, now)
      .run();
    const row = await db
      .prepare('SELECT cursor, finished_at FROM newsletter_sends WHERE edition = ?')
      .bind(edition)
      .first<{ cursor: string; finished_at: number | null }>();
    return row && row.finished_at === null ? { cursor: row.cursor } : null;
  },
  async recipients(lang, cursor, limit) {
    const { results } = await db
      .prepare(
        `SELECT email FROM subscribers WHERE lang = ? AND confirmed_at IS NOT NULL AND email > ?
         ORDER BY email LIMIT ?`,
      )
      .bind(lang, cursor, limit)
      .all<{ email: string }>();
    return results.map((row) => row.email);
  },
  async advance(edition, cursor) {
    await db.prepare('UPDATE newsletter_sends SET cursor = ? WHERE edition = ?').bind(cursor, edition).run();
  },
  async finish(edition, now) {
    await db
      .prepare('UPDATE newsletter_sends SET finished_at = ? WHERE edition = ?')
      .bind(now, edition)
      .run();
  },
});

/** The monthly report's reads and writes (worker/report.ts). */
export const d1Report = (db: D1Database): ReportStore => ({
  async postTotals() {
    const { results } = await db
      .prepare('SELECT slug, views, reads, helped, shared FROM post_stats ORDER BY slug')
      .all<PostTotals>();
    return results;
  },
  async snapshot(month) {
    const taken = await db.prepare('SELECT month FROM snapshot_months WHERE month = ?').bind(month).first();
    if (!taken) return null;
    const { results } = await db
      .prepare('SELECT slug, views, reads, helped, shared FROM stats_snapshots WHERE month = ? ORDER BY slug')
      .bind(month)
      .all<PostTotals>();
    return results;
  },
  async saveSnapshot(month, rows, now) {
    for (const row of rows)
      await db
        .prepare(
          `INSERT INTO stats_snapshots (month, slug, views, reads, helped, shared) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (month, slug) DO NOTHING`,
        )
        .bind(month, row.slug, row.views, row.reads, row.helped, row.shared)
        .run();
    await db
      .prepare('INSERT INTO snapshot_months (month, taken_at) VALUES (?, ?) ON CONFLICT (month) DO NOTHING')
      .bind(month, now)
      .run();
  },
  async newsletterNow() {
    const { results } = await db
      .prepare('SELECT lang, COUNT(*) AS n FROM subscribers WHERE confirmed_at IS NOT NULL GROUP BY lang')
      .all<{ lang: Lang; n: number }>();
    const pending = await db
      .prepare('SELECT COUNT(*) AS n FROM subscribers WHERE confirmed_at IS NULL')
      .first<{ n: number }>();
    const confirmed = { en: 0, es: 0 };
    for (const row of results) confirmed[row.lang] = row.n;
    return { confirmed, pending: pending?.n ?? 0 };
  },
  async joined(from, to) {
    const row = await db
      .prepare('SELECT COUNT(*) AS n FROM subscribers WHERE confirmed_at >= ? AND confirmed_at < ?')
      .bind(from, to)
      .first<{ n: number }>();
    return row?.n ?? 0;
  },
  async left(month) {
    const row = await db
      .prepare('SELECT left_count AS n FROM newsletter_months WHERE month = ?')
      .bind(month)
      .first<{ n: number }>();
    return row?.n ?? 0;
  },
  async editionsSent(from, to) {
    const row = await db
      .prepare('SELECT COUNT(*) AS n FROM newsletter_sends WHERE finished_at >= ? AND finished_at < ?')
      .bind(from, to)
      .first<{ n: number }>();
    return row?.n ?? 0;
  },
  async wasSent(month) {
    return (await db.prepare('SELECT month FROM reports_sent WHERE month = ?').bind(month).first()) !== null;
  },
  async markSent(month, now) {
    await db
      .prepare('INSERT INTO reports_sent (month, sent_at) VALUES (?, ?) ON CONFLICT (month) DO NOTHING')
      .bind(month, now)
      .run();
  },
});
