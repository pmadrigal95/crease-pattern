/**
 * The Worker's stores on D1: reader counts (worker/stats.ts) and subscribers
 * (worker/newsletter.ts). Cloudflare's types are written out here, only the parts used, to avoid
 * a types package. tests/unit/newsletter-d1.test.ts runs this SQL against SQLite.
 */
import type { Lang, SubscriberStore } from './newsletter';
import { COLUMN, type CountStore } from './stats';

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
export interface D1Database {
  prepare(query: string): D1Statement;
}

export const d1Counts = (db: D1Database): CountStore => ({
  async get(slug) {
    const row = await db
      .prepare('SELECT views, reads, helped FROM post_stats WHERE slug = ?')
      .bind(slug)
      .first<{ views: number; reads: number; helped: number }>();
    return row ?? { views: 0, reads: 0, helped: 0 };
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
    return row?.lang ?? null;
  },
  async purgeExpired(now) {
    await db
      .prepare('DELETE FROM subscribers WHERE confirmed_at IS NULL AND confirm_expires <= ?')
      .bind(now)
      .run();
  },
});
