import { describe, expect, test } from 'vitest';
import { d1Subscribers } from '../../worker/d1';
import {
  CONFIRM_TTL_MS,
  RESEND_GAP_MS,
  handleNewsletter,
  toEmail,
  type Lang,
  type NewsletterDeps,
} from '../../worker/newsletter';
import { sha256, unsubscribeToken } from '../../worker/tokens';
import { migratedDb, sqliteD1 } from '../support/sqlite-d1';

// The newsletter's subscribe, confirm and leave (M8), run without Cloudflare: the real migration
// and the real D1 SQL on SQLite in memory, a counter as the rate limiter, and a mailbox array.

const ORIGIN = 'https://pablomadrigal.dev';
const SECRET = 'test-secret';

/** `secret: null` runs it before NEWSLETTER_SECRET is set. */
const setup = ({ limit = 100, secret = SECRET as string | null } = {}) => {
  const db = migratedDb('0001_post_stats.sql', '0002_subscribers.sql', '0004_monthly_report.sql');
  const mailbox: { to: string; lang: Lang; confirmUrl: string }[] = [];
  const clock = { now: 1_800_000_000_000 };
  let tokens = 0;
  let asked = 0;
  const deps: NewsletterDeps = {
    store: d1Subscribers(sqliteD1(db)),
    limiter: { allow: async () => ++asked <= limit },
    mailer: { sendConfirmation: async (message) => void mailbox.push(message) },
    secret: secret ?? undefined,
    now: () => clock.now,
    newToken: () => `token-${++tokens}`,
  };
  const rows = () =>
    db.prepare('SELECT email, lang, confirmed_at, confirm_hash FROM subscribers ORDER BY email').all();
  return { db, deps, mailbox, clock, rows };
};

const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
  });

const subscribe = (deps: NewsletterDeps, fields: Record<string, string>, headers = {}) =>
  handleNewsletter(post('/api/subscribe', new URLSearchParams(fields).toString(), headers), deps);

const get = (deps: NewsletterDeps, pathAndQuery: string) =>
  handleNewsletter(new Request(`${ORIGIN}${pathAndQuery}`), deps);

const confirmPath = (confirmUrl: string) => {
  const url = new URL(confirmUrl);
  return `${url.pathname}${url.search}`;
};

describe('when the email cannot be sent', () => {
  test('keeps nothing when the email cannot be sent, so trying again works at once', async () => {
    const { deps, mailbox, rows } = setup();
    const send = deps.mailer.sendConfirmation;
    deps.mailer.sendConfirmation = async () => {
      throw new Error('Resend is down');
    };
    expect((await subscribe(deps, { email: 'ana@example.com' }))?.status).toBe(502);
    expect(rows()).toEqual([]);
    deps.mailer.sendConfirmation = send;
    expect((await subscribe(deps, { email: 'ana@example.com' }))?.status).toBe(303);
    expect(mailbox).toHaveLength(1);
    expect(rows()).toHaveLength(1);
  });
});

describe('subscribing', () => {
  test('keeps the address as pending, mails its link, and says to check the inbox', async () => {
    const { deps, mailbox, rows } = setup();
    const response = await subscribe(deps, { email: '  Ana@Example.com ', lang: 'es' });
    expect(response?.status).toBe(303);
    expect(response?.headers.get('location')).toBe(`${ORIGIN}/es/precrease/subscribe/check`);
    expect(rows()).toEqual([
      { email: 'ana@example.com', lang: 'es', confirmed_at: null, confirm_hash: await sha256('token-1') },
    ]);
    expect(mailbox).toEqual([
      { to: 'ana@example.com', lang: 'es', confirmUrl: `${ORIGIN}/api/confirm?token=token-1&lang=es` },
    ]);
  });

  test('answers a script with 202 when it asks for JSON', async () => {
    const { deps } = setup();
    const response = await subscribe(deps, { email: 'ana@example.com' }, { Accept: 'application/json' });
    expect(response?.status).toBe(202);
    expect(await response?.json()).toEqual({ ok: true });
  });

  test('takes JSON too', async () => {
    const { deps, mailbox } = setup();
    const request = post('/api/subscribe', JSON.stringify({ email: 'ana@example.com', lang: 'en' }), {
      'Content-Type': 'application/json',
    });
    expect((await handleNewsletter(request, deps))?.status).toBe(303);
    expect(mailbox).toHaveLength(1);
  });

  test('stores no token as mailed: only hashes reach the table', async () => {
    const { db, deps } = setup();
    await subscribe(deps, { email: 'ana@example.com' });
    const stored = JSON.stringify(db.prepare('SELECT * FROM subscribers').all());
    expect(stored).not.toContain('token-1');
    expect(stored).not.toContain(await unsubscribeToken(SECRET, 'ana@example.com'));
  });

  test('mails a pending address again only after a pause, with a fresh link', async () => {
    const { deps, mailbox, clock } = setup();
    await subscribe(deps, { email: 'ana@example.com' });
    await subscribe(deps, { email: 'ana@example.com' });
    expect(mailbox).toHaveLength(1);
    clock.now += RESEND_GAP_MS;
    await subscribe(deps, { email: 'ana@example.com' });
    expect(mailbox.map((mail) => mail.confirmUrl)).toEqual([
      `${ORIGIN}/api/confirm?token=token-1&lang=en`,
      `${ORIGIN}/api/confirm?token=token-2&lang=en`,
    ]);
  });

  test('gives a confirmed address the same answer, and neither mails it nor changes it', async () => {
    const { deps, mailbox, rows } = setup();
    await subscribe(deps, { email: 'ana@example.com', lang: 'es' });
    await get(deps, confirmPath(mailbox[0]!.confirmUrl));
    const again = await subscribe(deps, { email: 'ana@example.com', lang: 'en' });
    expect(again?.headers.get('location')).toBe(`${ORIGIN}/precrease/subscribe/check`);
    expect(mailbox).toHaveLength(1);
    expect(rows()).toMatchObject([{ lang: 'es', confirmed_at: expect.any(Number) }]);
  });

  test.each(['', 'not-an-address', 'a@b', `${'a'.repeat(250)}@example.com`])(
    'refuses %j as an address',
    async (email) => {
      const { deps, rows } = setup();
      expect((await subscribe(deps, { email }))?.status).toBe(400);
      expect(rows()).toEqual([]);
    },
  );

  test('tells a bot that filled the hidden field the same thing, and keeps nothing', async () => {
    const { deps, mailbox, rows } = setup();
    const response = await subscribe(deps, { email: 'bot@example.com', website: 'https://spam.example' });
    expect(response?.status).toBe(303);
    expect(mailbox).toEqual([]);
    expect(rows()).toEqual([]);
  });

  test('refuses another site posting the form', async () => {
    const { deps, rows } = setup();
    const response = await subscribe(deps, { email: 'ana@example.com' }, { 'Sec-Fetch-Site': 'cross-site' });
    expect(response?.status).toBe(403);
    expect(rows()).toEqual([]);
  });

  test('slows down a visitor past the limit', async () => {
    const { deps } = setup({ limit: 1 });
    expect((await subscribe(deps, { email: 'ana@example.com' }))?.status).toBe(303);
    expect((await subscribe(deps, { email: 'ben@example.com' }))?.status).toBe(429);
  });

  test('is closed until the secret is set', async () => {
    const { deps } = setup({ secret: null });
    expect((await subscribe(deps, { email: 'ana@example.com' }))?.status).toBe(503);
  });

  test('refuses a body too large to be a subscription', async () => {
    const { deps } = setup();
    expect((await subscribe(deps, { email: 'ana@example.com', note: 'x'.repeat(5000) }))?.status).toBe(413);
  });

  test('only takes POST', async () => {
    const { deps } = setup();
    expect((await get(deps, '/api/subscribe'))?.status).toBe(405);
  });
});

describe('confirming', () => {
  test('confirms the address and shows the page in its language', async () => {
    const { deps, mailbox, rows } = setup();
    await subscribe(deps, { email: 'ana@example.com', lang: 'es' });
    const response = await get(deps, confirmPath(mailbox[0]!.confirmUrl));
    expect(response?.headers.get('location')).toBe(`${ORIGIN}/es/precrease/subscribe/confirmed`);
    expect(rows()).toMatchObject([{ confirmed_at: deps.now(), confirm_hash: null }]);
  });

  test('works once: the same link afterwards says it expired', async () => {
    const { deps, mailbox } = setup();
    await subscribe(deps, { email: 'ana@example.com' });
    await get(deps, confirmPath(mailbox[0]!.confirmUrl));
    const again = await get(deps, confirmPath(mailbox[0]!.confirmUrl));
    expect(again?.headers.get('location')).toBe(`${ORIGIN}/precrease/subscribe/expired`);
  });

  test('refuses an expired link, and the next subscription deletes the stale address', async () => {
    const { deps, mailbox, clock, rows } = setup();
    await subscribe(deps, { email: 'ana@example.com', lang: 'es' });
    clock.now += CONFIRM_TTL_MS;
    const response = await get(deps, confirmPath(mailbox[0]!.confirmUrl));
    expect(response?.headers.get('location')).toBe(`${ORIGIN}/es/precrease/subscribe/expired`);
    expect(rows()).toMatchObject([{ confirmed_at: null }]);
    await subscribe(deps, { email: 'ben@example.com' });
    expect(rows()).toMatchObject([{ email: 'ben@example.com' }]);
  });

  test('ignores an older link once a newer one was mailed', async () => {
    const { deps, mailbox, clock } = setup();
    await subscribe(deps, { email: 'ana@example.com' });
    clock.now += RESEND_GAP_MS;
    await subscribe(deps, { email: 'ana@example.com' });
    const first = await get(deps, confirmPath(mailbox[0]!.confirmUrl));
    expect(first?.headers.get('location')).toBe(`${ORIGIN}/precrease/subscribe/expired`);
    const second = await get(deps, confirmPath(mailbox[1]!.confirmUrl));
    expect(second?.headers.get('location')).toBe(`${ORIGIN}/precrease/subscribe/confirmed`);
  });

  test('says expired without a token', async () => {
    const { deps } = setup();
    expect((await get(deps, '/api/confirm'))?.headers.get('location')).toBe(
      `${ORIGIN}/precrease/subscribe/expired`,
    );
  });
});

describe('leaving', () => {
  const subscribed = async () => {
    const context = setup();
    await subscribe(context.deps, { email: 'ana@example.com', lang: 'es' });
    await get(context.deps, confirmPath(context.mailbox[0]!.confirmUrl));
    const token = await unsubscribeToken(SECRET, 'ana@example.com');
    return { ...context, token };
  };

  test('a link opened by a mail scanner only leads to the page that asks first', async () => {
    const { deps, rows, token } = await subscribed();
    const response = await get(deps, `/api/unsubscribe?token=${token}&lang=es`);
    expect(response?.status).toBe(303);
    expect(response?.headers.get('location')).toBe(
      `${ORIGIN}/es/precrease/subscribe/leave?token=${token}&lang=es`,
    );
    expect(rows()).toHaveLength(1);
  });

  test('the form on that page deletes the address entirely', async () => {
    const { deps, rows, token } = await subscribed();
    const response = await handleNewsletter(
      post('/api/unsubscribe?lang=es', new URLSearchParams({ token }).toString()),
      deps,
    );
    expect(response?.headers.get('location')).toBe(`${ORIGIN}/es/precrease/subscribe/left`);
    expect(rows()).toEqual([]);
  });

  test("a mail app's one-click POST works from another site and answers 200", async () => {
    const { deps, rows, token } = await subscribed();
    const response = await handleNewsletter(
      post(`/api/unsubscribe?token=${token}`, 'List-Unsubscribe=One-Click', {
        'Sec-Fetch-Site': 'cross-site',
      }),
      deps,
    );
    expect(response?.status).toBe(200);
    expect(rows()).toEqual([]);
  });

  test('a wrong or missing token deletes nothing and still says goodbye', async () => {
    const { deps, rows } = await subscribed();
    const response = await handleNewsletter(post('/api/unsubscribe', 'token=wrong'), deps);
    expect(response?.headers.get('location')).toBe(`${ORIGIN}/precrease/subscribe/left`);
    expect(rows()).toHaveLength(1);
  });
});

describe('switching language', () => {
  const subscribed = async (confirmed = true) => {
    const context = setup();
    await subscribe(context.deps, { email: 'ana@example.com', lang: 'en' });
    if (confirmed) await get(context.deps, confirmPath(context.mailbox[0]!.confirmUrl));
    const token = await unsubscribeToken(SECRET, 'ana@example.com');
    const switchTo = (lang: Lang, headers = {}) =>
      handleNewsletter(
        post(`/api/language?lang=${lang}`, new URLSearchParams({ token }).toString(), headers),
        context.deps,
      );
    return { ...context, token, switchTo };
  };
  const langs = (rows: unknown[]) => rows.map((row) => (row as { lang: Lang }).lang);

  test('a link opened by a mail scanner only leads to the page that asks first, in the language offered', async () => {
    const { deps, rows, token } = await subscribed();
    const response = await get(deps, `/api/language?token=${token}&lang=es`);
    expect(response?.status).toBe(303);
    expect(response?.headers.get('location')).toBe(
      `${ORIGIN}/es/precrease/subscribe/switch?token=${token}&lang=es`,
    );
    expect(langs(rows())).toEqual(['en']);
  });

  test('the form on that page moves the address to that language, and says so in it', async () => {
    const { rows, switchTo } = await subscribed();
    const response = await switchTo('es');
    expect(response?.headers.get('location')).toBe(`${ORIGIN}/es/precrease/subscribe/switched`);
    expect(langs(rows())).toEqual(['es']);
    await switchTo('en');
    expect(langs(rows())).toEqual(['en']);
  });

  test('an address not confirmed yet keeps its language', async () => {
    const { rows, switchTo } = await subscribed(false);
    await switchTo('es');
    expect(langs(rows())).toEqual(['en']);
  });

  test('a wrong token changes nothing', async () => {
    const { deps, rows } = await subscribed();
    await handleNewsletter(post('/api/language?lang=es', 'token=wrong'), deps);
    expect(langs(rows())).toEqual(['en']);
  });

  test('refuses another site posting the form', async () => {
    const { rows, switchTo } = await subscribed();
    expect((await switchTo('es', { 'Sec-Fetch-Site': 'cross-site' }))?.status).toBe(403);
    expect(langs(rows())).toEqual(['en']);
  });
});

describe('everything else', () => {
  test('is left to the next handler', async () => {
    const { deps } = setup();
    expect(await get(deps, '/api/stats/a-post')).toBeNull();
  });

  test('an address is trimmed and lowercased before it is stored', () => {
    expect(toEmail(' Ana@Example.COM ')).toBe('ana@example.com');
  });

  test('the unsubscribe token is the same every time for an address, and differs between them', async () => {
    const ana = await unsubscribeToken(SECRET, 'ana@example.com');
    expect(await unsubscribeToken(SECRET, 'ana@example.com')).toBe(ana);
    expect(await unsubscribeToken(SECRET, 'ben@example.com')).not.toBe(ana);
    expect(await unsubscribeToken('another-secret', 'ana@example.com')).not.toBe(ana);
  });
});
