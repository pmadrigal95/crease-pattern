/**
 * The monthly report (ADR 0011): on the 1st of each month, an email to Pablo with the month
 * before: the site's traffic (worker/analytics.ts), each Precrease post's views, reads, "this
 * helped" and shares, and the newsletter's readers. Totals only, from tables that hold nothing per
 * person.
 *
 * It rides the hourly run (wrangler.jsonc, triggers), so a failed send is tried again an hour
 * later:
 *
 * - The first run on the 1st (UTC) keeps a snapshot of every post's totals. post_stats only adds
 *   up, so a month's numbers are the next snapshot minus this one.
 * - From 14:00 UTC on the 1st (8:00 in Costa Rica) the month before is mailed, once
 *   (reports_sent).
 *
 * Written against a store, a traffic source and a mailer, so unit tests run it without
 * Cloudflare or Resend. The email itself is worker/email/report.ts.
 */
import type { SiteTraffic, TrafficSource } from './analytics';

/** "2026-12": a calendar month in UTC. */
export type Month = string;

export interface PostTotals {
  slug: string;
  views: number;
  reads: number;
  helped: number;
  shared: number;
}

export interface NewsletterNow {
  confirmed: { en: number; es: number };
  /** Addresses that signed up and haven't confirmed yet. */
  pending: number;
}

export interface ReportStore {
  /** Every post's totals right now. */
  postTotals(): Promise<PostTotals[]>;
  /** The totals kept when a month began, or null when none was kept. */
  snapshot(month: Month): Promise<PostTotals[] | null>;
  saveSnapshot(month: Month, rows: PostTotals[], now: number): Promise<void>;
  newsletterNow(): Promise<NewsletterNow>;
  /** Addresses confirmed between two moments (ms), end excluded. */
  joined(from: number, to: number): Promise<number>;
  /** Addresses that left during a month. */
  left(month: Month): Promise<number>;
  /** Editions whose sending finished between two moments (ms), end excluded. */
  editionsSent(from: number, to: number): Promise<number>;
  wasSent(month: Month): Promise<boolean>;
  markSent(month: Month, now: number): Promise<void>;
}

/** A post's title as the report shows it, from /precrease/newsletter.json. */
export interface PostName {
  slug: string;
  number: number;
  title: string;
}

export interface PostMonth extends PostTotals {
  number: number | null;
  title: string;
}

/** Everything the email shows. A part that couldn't be read is null, and the email says so. */
export interface Report {
  month: Month;
  /** True for a month still under way (a test send or a preview). */
  partial: boolean;
  /** Where the numbers stop (ms): the next month's start, or now for a month under way. */
  asOf: number;
  /** No snapshot from when the month began: counts run from the start. */
  sinceStart: boolean;
  traffic: SiteTraffic | null;
  trafficError: string | null;
  previousTraffic: SiteTraffic | null;
  posts: PostMonth[];
  postTotals: Omit<PostTotals, 'slug'>;
  previousPostTotals: Omit<PostTotals, 'slug'> | null;
  allTime: Omit<PostTotals, 'slug'>;
  newsletter: NewsletterNow & {
    joined: number;
    left: number;
    editionsSent: number;
    previousJoined: number | null;
    previousLeft: number | null;
  };
}

/** The hour (UTC) on the 1st from which the month before is mailed: 8:00 in Costa Rica. */
export const SEND_HOUR_UTC = 14;

export const monthOf = (date: Date): Month => date.toISOString().slice(0, 7);
export const monthStart = (month: Month): Date => new Date(`${month}-01T00:00:00Z`);
export const addMonths = (month: Month, n: number): Month => {
  const date = monthStart(month);
  date.setUTCMonth(date.getUTCMonth() + n);
  return monthOf(date);
};

const ZERO = { views: 0, reads: 0, helped: 0, shared: 0 };
const KEYS = ['views', 'reads', 'helped', 'shared'] as const;

/** Each post's numbers between two snapshots; a post missing from the earlier one starts at 0. */
export const difference = (end: PostTotals[], start: PostTotals[] | null): PostTotals[] => {
  const before = new Map((start ?? []).map((row) => [row.slug, row]));
  return end.map((row) => {
    const base = before.get(row.slug) ?? { ...ZERO, slug: row.slug };
    // Counts never go down, except when they were reset: then the month starts from 0.
    const reset = KEYS.some((key) => row[key] < base[key]);
    return Object.fromEntries([
      ['slug', row.slug],
      ...KEYS.map((key) => [key, reset ? row[key] : row[key] - base[key]]),
    ]) as unknown as PostTotals;
  });
};

export const sum = (rows: PostTotals[]): Omit<PostTotals, 'slug'> =>
  rows.reduce(
    (total, row) => ({
      views: total.views + row.views,
      reads: total.reads + row.reads,
      helped: total.helped + row.helped,
      shared: total.shared + row.shared,
    }),
    { ...ZERO },
  );

export interface BuildDeps {
  store: ReportStore;
  traffic: TrafficSource | null;
  names: () => Promise<PostName[]>;
  now: () => number;
}

/**
 * The report for a month. A finished month runs from its snapshot to the next one; a month still
 * under way runs from its snapshot to now.
 */
export const buildReport = async (month: Month, deps: BuildDeps): Promise<Report> => {
  const { store } = deps;
  const now = deps.now();
  const from = monthStart(month);
  const nextMonth = addMonths(month, 1);
  const partial = now < monthStart(nextMonth).getTime();
  const to = partial ? new Date(now) : monthStart(nextMonth);
  const previous = addMonths(month, -1);

  const current = await store.postTotals();
  const start = await store.snapshot(month);
  const end = partial ? current : ((await store.snapshot(nextMonth)) ?? current);
  const before = await store.snapshot(previous);

  const names = new Map((await deps.names().catch(() => [])).map((name) => [name.slug, name]));
  const posts = difference(end, start)
    .map((row) => ({
      ...row,
      number: names.get(row.slug)?.number ?? null,
      title: names.get(row.slug)?.title ?? row.slug,
    }))
    .filter((row) => KEYS.some((key) => row[key] > 0))
    .sort((a, b) => b.reads - a.reads || b.views - a.views);

  let traffic: SiteTraffic | null = null;
  let trafficError: string | null = deps.traffic
    ? null
    : 'faltan los secretos CF_ANALYTICS_TOKEN, CF_ACCOUNT_ID o CF_WEB_ANALYTICS_SITE_TAG';
  let previousTraffic: SiteTraffic | null = null;
  if (deps.traffic) {
    try {
      traffic = await deps.traffic(from, to);
      // A month with no page views at all is a month before analytics, not a month to beat.
      previousTraffic = await deps
        .traffic(monthStart(previous), from)
        .then((month) => (month.pageViews > 0 ? month : null))
        .catch(() => null);
    } catch (error) {
      trafficError = error instanceof Error ? error.message : String(error);
    }
  }

  const fromMs = from.getTime();
  const toMs = to.getTime();
  const previousFromMs = monthStart(previous).getTime();
  return {
    month,
    partial,
    asOf: toMs,
    sinceStart: start === null,
    traffic,
    trafficError,
    previousTraffic,
    posts,
    postTotals: sum(difference(end, start)),
    previousPostTotals: start && before ? sum(difference(start, before)) : null,
    allTime: sum(current),
    newsletter: {
      ...(await store.newsletterNow()),
      joined: await store.joined(fromMs, toMs),
      left: await store.left(month),
      editionsSent: await store.editionsSent(fromMs, toMs),
      previousJoined: await store.joined(previousFromMs, fromMs),
      previousLeft: await store.left(previous),
    },
  };
};

export interface RunDeps extends BuildDeps {
  send(report: Report): Promise<void>;
}

/**
 * The hourly step: keep this month's snapshot if it isn't kept yet, and from 14:00 UTC on the 1st
 * mail last month's report, once. Returns the month mailed, or null.
 */
export const runMonthlyReport = async (deps: RunDeps): Promise<Month | null> => {
  const now = new Date(deps.now());
  const month = monthOf(now);
  // Only on the 1st: a snapshot taken later in the month would pass for its start. A month
  // without one is reported from the start, and says so.
  if (now.getUTCDate() === 1 && (await deps.store.snapshot(month)) === null)
    await deps.store.saveSnapshot(month, await deps.store.postTotals(), now.getTime());

  const due = new Date(monthStart(month).getTime() + SEND_HOUR_UTC * 3_600_000);
  const last = addMonths(month, -1);
  if (now < due || (await deps.store.wasSent(last))) return null;
  await deps.send(await buildReport(last, deps));
  await deps.store.markSent(last, now.getTime());
  return last;
};

/**
 * GET /api/report shows this month so far as the email would (HTML); POST mails it as a test.
 * Neither keeps a snapshot or marks anything sent. Both need `Authorization: Bearer <REPORT_KEY>`;
 * without the key set, the route doesn't exist.
 */
export interface RouteDeps extends BuildDeps {
  key: string | undefined;
  render(report: Report, test: boolean): { subject: string; html: string; text: string };
  sendTest(email: { subject: string; html: string; text: string }): Promise<void>;
}

const sameText = async (a: string, b: string) => {
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [x, y] = [await digest(a), await digest(b)];
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x[i]! ^ y[i]!;
  return diff === 0;
};

export const handleReport = async (request: Request, deps: RouteDeps): Promise<Response | null> => {
  if (new URL(request.url).pathname !== '/api/report') return null;
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!deps.key || !given || !(await sameText(given, deps.key)))
    return new Response('Not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const report = await buildReport(monthOf(new Date(deps.now())), deps);
  if (request.method === 'GET')
    return new Response(deps.render(report, true).html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  if (request.method !== 'POST')
    return new Response('Use GET or POST.', { status: 405, headers: { Allow: 'GET, POST' } });
  await deps.sendTest(deps.render(report, true));
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
};
