import { describe, expect, test } from 'vitest';
import type { SiteTraffic, TrafficSource } from '../../worker/analytics';
import { d1Counts, d1Report, d1Subscribers } from '../../worker/d1';
import { change, highlights, reportEmail } from '../../worker/email/report';
import {
  addMonths,
  buildReport,
  difference,
  handleReport,
  runMonthlyReport,
  type Report,
  type RunDeps,
} from '../../worker/report';
import { migratedDb, sqliteD1 } from '../support/sqlite-d1';

// The monthly report (worker/report.ts, ADR 0011), run without Cloudflare or Resend: the real
// migrations and SQL on SQLite in memory, a fixed traffic source, and an outbox.

const ORIGIN = 'https://pablomadrigal.dev';
const SLUG = 'the-work-before-the-shape';

const traffic = (visits: number): SiteTraffic => ({
  visits,
  pageViews: visits * 3,
  pages: [{ name: '/', count: visits }],
  referrers: [
    { name: '', count: 40 },
    { name: 'www.linkedin.com', count: 25 },
  ],
  countries: [{ name: 'CR', count: visits }],
  devices: [
    { name: 'mobile', count: 3 },
    { name: 'desktop', count: 1 },
  ],
  vitals: { lcpMs: 1200, inpMs: 80, cls: 0.02 },
});

const setup = (clock: { now: number }, source: TrafficSource | null = async () => traffic(100)) => {
  const db = sqliteD1(
    migratedDb(
      '0001_post_stats.sql',
      '0002_subscribers.sql',
      '0003_newsletter_sends.sql',
      '0004_monthly_report.sql',
    ),
  );
  const outbox: Report[] = [];
  const deps: RunDeps = {
    store: d1Report(db),
    traffic: source,
    names: async () => [{ slug: SLUG, number: 1, title: 'The work before the shape' }],
    now: () => clock.now,
    send: async (report) => {
      outbox.push(report);
    },
  };
  const counts = d1Counts(db);
  const read = async (n: number) => {
    for (let i = 0; i < n; i += 1) {
      await counts.add(SLUG, 'view');
      await counts.add(SLUG, 'read');
    }
  };
  return { db, deps, outbox, counts, read };
};

const at = (iso: string) => Date.parse(iso);

describe('months', () => {
  test('a month is the snapshot after it minus the one before; new posts start at 0', () => {
    const end = [
      { slug: 'a', views: 10, reads: 4, helped: 1, shared: 2 },
      { slug: 'b', views: 3, reads: 1, helped: 0, shared: 0 },
    ];
    expect(difference(end, [{ slug: 'a', views: 6, reads: 4, helped: 0, shared: 1 }])).toEqual([
      { slug: 'a', views: 4, reads: 0, helped: 1, shared: 1 },
      { slug: 'b', views: 3, reads: 1, helped: 0, shared: 0 },
    ]);
  });

  test('counts that were reset make the month start from 0, never go negative', () => {
    expect(
      difference(
        [{ slug: 'a', views: 2, reads: 1, helped: 0, shared: 0 }],
        [{ slug: 'a', views: 50, reads: 20, helped: 3, shared: 1 }],
      ),
    ).toEqual([{ slug: 'a', views: 2, reads: 1, helped: 0, shared: 0 }]);
  });

  test('months step across a year', () => {
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });
});

describe('the hourly run', () => {
  test('keeps a snapshot on the 1st, mails last month from 14:00 UTC, once', async () => {
    const clock = { now: at('2027-01-01T00:15:00Z') };
    const { deps, outbox, read } = setup(clock);
    await read(5);
    expect(await runMonthlyReport(deps)).toBeNull();
    expect(await deps.store.snapshot('2027-01')).toHaveLength(1);

    await read(3); // January's reads.
    clock.now = at('2027-02-01T00:15:00Z');
    expect(await runMonthlyReport(deps)).toBeNull(); // Snapshot only: too early to mail.
    clock.now = at('2027-02-01T14:15:00Z');
    expect(await runMonthlyReport(deps)).toBe('2027-01');
    expect(await runMonthlyReport(deps)).toBeNull();

    expect(outbox).toHaveLength(1);
    const [report] = outbox;
    expect(report!.month).toBe('2027-01');
    expect(report!.partial).toBe(false);
    expect(report!.sinceStart).toBe(false);
    expect(report!.postTotals).toMatchObject({ views: 3, reads: 3 });
    expect(report!.allTime).toMatchObject({ views: 8, reads: 8 });
    expect(report!.posts[0]).toMatchObject({ number: 1, title: 'The work before the shape', reads: 3 });
  });

  test('a snapshot is kept only on the 1st; a month without one is reported from the start', async () => {
    const clock = { now: at('2026-12-11T15:15:00Z') };
    const { deps, outbox, read } = setup(clock);
    await read(2);
    await runMonthlyReport(deps);
    expect(await deps.store.snapshot('2026-12')).toBeNull();

    clock.now = at('2027-01-01T14:15:00Z');
    expect(await runMonthlyReport(deps)).toBe('2026-12');
    expect(outbox[0]!.sinceStart).toBe(true);
    expect(outbox[0]!.postTotals).toMatchObject({ views: 2, reads: 2 });
  });

  test('a failed send is tried again on the next run', async () => {
    const clock = { now: at('2027-01-01T14:15:00Z') };
    const { deps, outbox } = setup(clock);
    let fail = true;
    const flaky: RunDeps = {
      ...deps,
      send: async (report) => {
        if (fail) throw new Error('Resend is down');
        outbox.push(report);
      },
    };
    await expect(runMonthlyReport(flaky)).rejects.toThrow('Resend is down');
    fail = false;
    clock.now = at('2027-01-01T15:15:00Z');
    expect(await runMonthlyReport(flaky)).toBe('2026-12');
  });

  test('without traffic the report still goes, and says why', async () => {
    const clock = { now: at('2027-01-01T14:15:00Z') };
    const failing: TrafficSource = async () => {
      throw new Error('Cloudflare analytics answered 403');
    };
    const { deps, outbox } = setup(clock, failing);
    await runMonthlyReport(deps);
    expect(outbox[0]!.traffic).toBeNull();
    expect(outbox[0]!.trafficError).toBe('Cloudflare analytics answered 403');
    expect(reportEmail(outbox[0]!, ORIGIN).html).toContain('Cloudflare analytics answered 403.');
  });
});

describe('traffic in the report', () => {
  test('a month before with no page views is not compared against', async () => {
    const clock = { now: at('2026-12-11T15:00:00Z') };
    const quietBefore: TrafficSource = async (from) =>
      from.getTime() < at('2026-12-01T00:00:00Z') ? { ...traffic(0), pageViews: 0 } : traffic(50);
    const { deps } = setup(clock, quietBefore);
    const report = await buildReport('2026-12', deps);
    expect(report.traffic?.visits).toBe(50);
    expect(report.previousTraffic).toBeNull();
    expect(reportEmail(report, ORIGIN).html).not.toContain('desde 0');
  });

  test('says in Spanish what is missing when analytics is not set up, ending in one period', async () => {
    const clock = { now: at('2027-01-01T14:15:00Z') };
    const { deps, outbox } = setup(clock, null);
    await runMonthlyReport(deps);
    const html = reportEmail(outbox[0]!, ORIGIN).html;
    expect(html).toContain('faltan los secretos CF_ANALYTICS_TOKEN');
    expect(html).not.toContain('..');
  });
});

describe('the newsletter in the report', () => {
  test('counts confirmed readers per language, who joined in the month, and who left', async () => {
    const clock = { now: at('2027-01-20T10:00:00Z') };
    const { db, deps } = setup(clock);
    const subscribers = d1Subscribers(db);
    const add = async (email: string, lang: 'en' | 'es', confirmAt: number | null) => {
      await subscribers.savePending({
        email,
        lang,
        confirmHash: `c-${email}`,
        confirmExpires: at('2030-01-01T00:00:00Z'),
        unsubscribeHash: `u-${email}`,
      });
      if (confirmAt !== null) await subscribers.confirm(`c-${email}`, confirmAt);
    };
    await add('a@example.com', 'es', at('2026-12-20T00:00:00Z'));
    await add('b@example.com', 'es', at('2027-01-05T00:00:00Z'));
    await add('c@example.com', 'en', at('2027-01-06T00:00:00Z'));
    await add('d@example.com', 'en', null);
    await subscribers.remove('u-c@example.com');

    const report = await buildReport('2027-01', deps);
    expect(report.partial).toBe(true);
    expect(report.newsletter).toMatchObject({
      confirmed: { en: 0, es: 2 },
      pending: 1,
      joined: 1, // c joined too, but left: only the address that stayed is still there to count.
      previousJoined: 1,
    });
    // Leaving counts in the month it happens, by the Worker's clock (SQLite's here).
    expect(await deps.store.left(new Date().toISOString().slice(0, 7))).toBe(1);
  });
});

describe('the email', () => {
  const base = async () => {
    const clock = { now: at('2027-01-01T14:15:00Z') };
    const { deps, outbox, read } = setup(clock);
    await read(4);
    await runMonthlyReport(deps);
    return outbox[0]!;
  };

  test('opens with the month in a few lines, in Spanish', async () => {
    const report = await base();
    const lines = highlights(report);
    expect(lines[0]).toBe('Ensayo del mes: No. 001 · The work before the shape, con 4 lecturas completas.');
    expect(lines[1]).toContain('linkedin.com');
    expect(lines).toContain('Newsletter: 0 suscriptores nuevos y 0 bajas.');
    const email = reportEmail(report, ORIGIN);
    expect(email.subject).toBe('Informe de diciembre de 2026 · Crease Pattern');
    expect(email.text).toContain('PRECREASE');
    expect(email.html).not.toContain('Un abrazo');
  });

  test('flags a Web Vital that is no longer good', async () => {
    const report = await base();
    const slow = { ...report, traffic: { ...report.traffic!, vitals: { lcpMs: 3100, inpMs: 90, cls: 0.3 } } };
    expect(highlights(slow)).toEqual(
      expect.arrayContaining([
        'Alerta: LCP (carga) está en 3,1 s, mejorable.',
        'Alerta: CLS (estabilidad) está en 0,3, malo.',
      ]),
    );
  });

  test('escapes what it shows', async () => {
    const report = await base();
    const odd = { ...report, posts: [{ ...report.posts[0]!, title: '<script>x</script>' }] };
    expect(reportEmail(odd, ORIGIN).html).not.toContain('<script>x');
  });

  test('describes change against the month before', () => {
    expect(change(120, 100)).toBe('▲ 20 %');
    expect(change(80, 100)).toBe('▼ 20 %');
    expect(change(5, 0)).toBe('▲ desde 0');
    expect(change(5, null)).toBe('');
  });
});

describe('the test route', () => {
  const request = (method: string, key?: string) =>
    new Request(`${ORIGIN}/api/report`, { method, headers: key ? { Authorization: `Bearer ${key}` } : {} });

  const route = (clock: { now: number }) => {
    const { deps } = setup(clock);
    const sent: string[] = [];
    return {
      deps,
      sent,
      routeDeps: {
        ...deps,
        key: 'k3y',
        render: (report: Report, test: boolean) => reportEmail(report, ORIGIN, test),
        sendTest: async (email: { subject: string }) => {
          sent.push(email.subject);
        },
      },
    };
  };

  test('is not there without the right key', async () => {
    const { routeDeps } = route({ now: at('2027-01-11T15:00:00Z') });
    expect((await handleReport(request('GET'), routeDeps))!.status).toBe(404);
    expect((await handleReport(request('GET', 'nope'), routeDeps))!.status).toBe(404);
    expect((await handleReport(request('GET', 'k3y'), { ...routeDeps, key: undefined }))!.status).toBe(404);
    expect(await handleReport(new Request(`${ORIGIN}/api/stats/x`), routeDeps)).toBeNull();
  });

  test('shows this month so far, or mails it as a test, and keeps nothing', async () => {
    const clock = { now: at('2027-01-11T15:00:00Z') };
    const { deps, sent, routeDeps } = route(clock);
    const page = await handleReport(request('GET', 'k3y'), routeDeps);
    expect(page!.headers.get('Content-Type')).toContain('text/html');
    expect(await page!.text()).toContain('Mes en curso');
    expect((await handleReport(request('POST', 'k3y'), routeDeps))!.status).toBe(204);
    expect(sent).toEqual(['Prueba · Informe de enero de 2027 · Crease Pattern']);
    expect(await deps.store.snapshot('2027-01')).toBeNull();
    expect(await deps.store.wasSent('2027-01')).toBe(false);
  });
});
