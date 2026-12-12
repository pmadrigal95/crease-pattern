import { describe, expect, test } from 'vitest';
import { d1Deliveries, d1Subscribers } from '../../worker/d1';
import {
  BATCH_SIZE,
  deliverDueEditions,
  type DeliveryDeps,
  type Edition,
  type OutgoingEmail,
} from '../../worker/delivery';
import { handleNewsletter } from '../../worker/newsletter';
import { sha256, unsubscribeToken } from '../../worker/tokens';
import { migratedDb, sqliteD1 } from '../support/sqlite-d1';

// Sending each new Precrease edition (worker/delivery.ts), run without Cloudflare or Resend: the
// real migrations and SQL on SQLite in memory, and an outbox that records every batch.

const ORIGIN = 'https://pablomadrigal.dev';
const SECRET = 'test-secret';
const NOW = Date.parse('2026-12-10T12:15:00Z');

const edition = (over: Partial<Edition> = {}): Edition => ({
  slug: 'one-unit-thirty-shapes',
  lang: 'en',
  number: 4,
  kind: 'Essay',
  title: 'One unit, thirty shapes',
  description: 'Thirty units make a star.',
  date: '2026-12-10',
  path: '/precrease/one-unit-thirty-shapes',
  image: '/precrease/og/one-unit-thirty-shapes.png',
  live: true,
  ...over,
});

const setup = (editions: Edition[]) => {
  const db = migratedDb(
    '0001_post_stats.sql',
    '0002_subscribers.sql',
    '0003_newsletter_sends.sql',
    '0004_monthly_report.sql',
  );
  const outbox: { emails: OutgoingEmail[]; key: string }[] = [];
  const failOn = new Set<number>();
  const deps: DeliveryDeps = {
    editions: async () => editions,
    store: d1Deliveries(sqliteD1(db)),
    mailer: {
      sendBatch: async (emails, key) => {
        if (failOn.has(outbox.length + 1)) {
          failOn.clear();
          throw new Error('Resend is down');
        }
        outbox.push({ emails, key });
      },
    },
    secret: SECRET,
    origin: ORIGIN,
    now: () => NOW,
  };
  const subscribe = async (email: string, lang: 'en' | 'es', confirmed = true) =>
    db
      .prepare('INSERT INTO subscribers (email, lang, unsubscribe_hash, confirmed_at) VALUES (?, ?, ?, ?)')
      .run(email, lang, await sha256(await unsubscribeToken(SECRET, email)), confirmed ? NOW - 1 : null);
  const mailed = () => outbox.flatMap((batch) => batch.emails.map((email) => email.to));
  return { db, deps, outbox, failOn, subscribe, mailed };
};

describe('sending a new edition', () => {
  test('mails it to the confirmed readers of its language, and to no one else', async () => {
    const { deps, subscribe, mailed } = setup([edition()]);
    await subscribe('ana@example.com', 'en');
    await subscribe('bea@example.com', 'es');
    await subscribe('cy@example.com', 'en', false);
    expect(await deliverDueEditions(deps)).toBe(1);
    expect(mailed()).toEqual(['ana@example.com']);
  });

  test('gives each reader their own way out, in the body and as one-click headers', async () => {
    const { deps, subscribe, outbox } = setup([edition()]);
    await subscribe('ana@example.com', 'en');
    await deliverDueEditions(deps);
    const email = outbox[0]!.emails[0]!;
    const link = `${ORIGIN}/api/unsubscribe?token=${await unsubscribeToken(SECRET, 'ana@example.com')}&lang=en`;
    expect(email.headers).toEqual({
      'List-Unsubscribe': `<${link}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
    expect(email.text).toContain(link);
    expect(email.subject).toBe('One unit, thirty shapes');
    expect(email.html).toContain(`${ORIGIN}/precrease/og/one-unit-thirty-shapes.png`);
  });

  test('offers each reader the other language, with the same token', async () => {
    const { deps, subscribe, outbox } = setup([edition()]);
    await subscribe('ana@example.com', 'en');
    await deliverDueEditions(deps);
    const token = await unsubscribeToken(SECRET, 'ana@example.com');
    expect(outbox[0]!.emails[0]!.text).toContain(`${ORIGIN}/api/language?token=${token}&lang=es`);
  });

  test("a mail app's one-click unsubscribe, from those headers, removes the reader", async () => {
    const { db, deps, subscribe, outbox } = setup([edition()]);
    await subscribe('ana@example.com', 'en');
    await deliverDueEditions(deps);
    const link = /<(.+)>/.exec(outbox[0]!.emails[0]!.headers['List-Unsubscribe']!)![1]!;
    const response = await handleNewsletter(
      new Request(link, {
        method: 'POST',
        body: 'List-Unsubscribe=One-Click',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }),
      {
        store: d1Subscribers(sqliteD1(db)),
        limiter: { allow: async () => true },
        mailer: { sendConfirmation: async () => undefined },
        secret: SECRET,
        now: () => NOW,
      },
    );
    expect(response?.status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM subscribers').get()).toEqual({ n: 0 });
  });

  test('sends each edition once, however many runs follow', async () => {
    const { deps, subscribe, mailed } = setup([edition()]);
    await subscribe('ana@example.com', 'en');
    await deliverDueEditions(deps);
    expect(await deliverDueEditions(deps)).toBe(0);
    expect(mailed()).toEqual(['ana@example.com']);
  });

  test('leaves out what is old, unpublished, not yet out, or in no language it sends', async () => {
    const { deps, subscribe, mailed } = setup([
      edition({ slug: 'old', date: '2026-11-13' }),
      edition({ slug: 'draft', live: false }),
      edition({ slug: 'tomorrow', date: '2026-12-11' }),
      edition({ slug: 'french', lang: 'fr' }),
    ]);
    await subscribe('ana@example.com', 'en');
    expect(await deliverDueEditions(deps)).toBe(0);
    expect(mailed()).toEqual([]);
  });

  test('still sends an edition from two days ago, if a run was missed', async () => {
    const { deps, subscribe, mailed } = setup([edition({ date: '2026-12-08' })]);
    await subscribe('ana@example.com', 'en');
    await deliverDueEditions(deps);
    expect(mailed()).toEqual(['ana@example.com']);
  });
});

describe('when Resend stops halfway', () => {
  test('the next run picks up after the last batch it took, and nobody gets it twice', async () => {
    const { deps, subscribe, failOn, mailed, outbox } = setup([edition()]);
    const readers = Array.from(
      { length: BATCH_SIZE + 30 },
      (_, i) => `r${String(i).padStart(3, '0')}@example.com`,
    );
    for (const email of readers) await subscribe(email, 'en');
    failOn.add(2);
    await expect(deliverDueEditions(deps)).rejects.toThrow('Resend is down');
    expect(mailed()).toHaveLength(BATCH_SIZE);
    expect(await deliverDueEditions(deps)).toBe(30);
    expect(mailed()).toEqual(readers);
    expect(new Set(outbox.map((batch) => batch.key)).size).toBe(2);
  });
});
