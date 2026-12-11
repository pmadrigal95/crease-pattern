/**
 * The site's Worker. Everything is static (dist/) and served as assets; this code runs first only
 * for pages and /api/*, never for the hashed files beside them (wrangler.jsonc,
 * assets.run_worker_first). It moves the former workers.dev host to the domain
 * (worker/canonical.ts), answers the reader counts of Precrease posts (worker/stats.ts) and the
 * newsletter's subscribe, confirm and leave (worker/newsletter.ts). Once an hour it mails new
 * Precrease editions to their confirmed readers (worker/delivery.ts), and on the 1st of each month
 * it mails Pablo last month's report (worker/report.ts). No npm dependencies on
 * purpose: the deploy job bundles this file on its own, next to the Cloudflare token, without
 * installing anything.
 */
import { cloudflareTraffic, type TrafficSource } from './analytics';
import { CANONICAL_ORIGIN, redirectToCanonical } from './canonical';
import { d1Counts, d1Deliveries, d1Report, d1Subscribers, type D1Database } from './d1';
import { deliverDueEditions, type Edition } from './delivery';
import { reportEmail } from './email/report';
import type { Limiter } from './http';
import { resendBatchMailer, resendMailer, resendSingleMailer } from './mail';
import { handleNewsletter, type Mailer } from './newsletter';
import { handleReport, runMonthlyReport, type BuildDeps, type PostName } from './report';
import { handleStats } from './stats';

/** The parts of Cloudflare's bindings this Worker uses, typed here to avoid a types package. */
interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
interface Fetcher {
  fetch(request: Request): Promise<Response>;
}
interface Env {
  ASSETS: Fetcher;
  READERS: D1Database;
  READER_LIMIT: RateLimit;
  NEWSLETTER_SECRET?: string;
  RESEND_API_KEY?: string;
  /** The monthly report (ADR 0011): where it goes, and the key for its test route. */
  REPORT_TO?: string;
  REPORT_KEY?: string;
  /** Cloudflare Web Analytics, read-only, for the report's traffic. */
  CF_ANALYTICS_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  CF_WEB_ANALYTICS_SITE_TAG?: string;
}

/** Without RESEND_API_KEY nothing can be mailed, so the newsletter stays closed (503). */
const noMail: Mailer = {
  sendConfirmation: async () => {
    throw new Error('RESEND_API_KEY is not set.');
  },
};

/** Every published edition, read from the site's own assets (src/pages/precrease/newsletter.json.ts). */
const publishedEditions = (assets: Fetcher) => async (): Promise<Edition[]> => {
  const response = await assets.fetch(new Request(`${CANONICAL_ORIGIN}/precrease/newsletter.json`));
  if (!response.ok) throw new Error(`newsletter.json answered ${response.status}.`);
  return ((await response.json()) as { editions: Edition[] }).editions;
};

/** The hourly run (wrangler.jsonc, triggers): mails what came out, once (worker/delivery.ts). */
const deliver = async (env: Env) => {
  if (!env.RESEND_API_KEY || !env.NEWSLETTER_SECRET) return;
  const sent = await deliverDueEditions({
    editions: publishedEditions(env.ASSETS),
    store: d1Deliveries(env.READERS),
    mailer: resendBatchMailer(env.RESEND_API_KEY),
    secret: env.NEWSLETTER_SECRET,
    origin: CANONICAL_ORIGIN,
    now: Date.now,
  });
  if (sent > 0) console.log(`Precrease by email: ${sent} sent.`);
};

/** What the monthly report reads: D1, the site's traffic, and the posts' titles. */
const reportDeps = (env: Env): BuildDeps => {
  const traffic: TrafficSource | null =
    env.CF_ANALYTICS_TOKEN && env.CF_ACCOUNT_ID && env.CF_WEB_ANALYTICS_SITE_TAG
      ? cloudflareTraffic({
          token: env.CF_ANALYTICS_TOKEN,
          accountTag: env.CF_ACCOUNT_ID,
          siteTag: env.CF_WEB_ANALYTICS_SITE_TAG,
          ownHost: new URL(CANONICAL_ORIGIN).host,
        })
      : null;
  const names = async (): Promise<PostName[]> =>
    (await publishedEditions(env.ASSETS)()).map(({ slug, number, title }) => ({ slug, number, title }));
  return { store: d1Report(env.READERS), traffic, names, now: Date.now };
};

/** The hourly run's other half: the 1st's snapshot, and last month's report once it's due. */
const report = async (env: Env) => {
  if (!env.RESEND_API_KEY || !env.REPORT_TO) return;
  const mailer = resendSingleMailer(env.RESEND_API_KEY);
  const to = env.REPORT_TO;
  const sent = await runMonthlyReport({
    ...reportDeps(env),
    send: (built) => mailer.send({ to, ...reportEmail(built, CANONICAL_ORIGIN) }, `report-${built.month}`),
  });
  if (sent) console.log(`Monthly report for ${sent} sent.`);
};

export default {
  async scheduled(_controller: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    ctx.waitUntil(deliver(env));
    ctx.waitUntil(report(env));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const moved = redirectToCanonical(request);
    if (moved) return moved;
    const limiter: Limiter = { allow: async (key) => (await env.READER_LIMIT.limit({ key })).success };
    const postExists = async (slug: string) => {
      const page = await env.ASSETS.fetch(
        new Request(new URL(`/precrease/${slug}`, request.url), { method: 'HEAD' }),
      );
      return page.ok;
    };
    const response =
      (await handleStats(request, { store: d1Counts(env.READERS), limiter, postExists })) ??
      (await handleReport(request, {
        ...reportDeps(env),
        key: env.RESEND_API_KEY && env.REPORT_TO ? env.REPORT_KEY : undefined,
        render: (built, test) => reportEmail(built, CANONICAL_ORIGIN, test),
        sendTest: async (email) => {
          const key = `report-test-${Date.now()}`;
          await resendSingleMailer(env.RESEND_API_KEY!).send({ to: env.REPORT_TO!, ...email }, key);
        },
      })) ??
      (await handleNewsletter(request, {
        store: d1Subscribers(env.READERS),
        limiter,
        mailer: env.RESEND_API_KEY ? resendMailer(env.RESEND_API_KEY) : noMail,
        secret: env.RESEND_API_KEY ? env.NEWSLETTER_SECRET : undefined,
        now: Date.now,
      }));
    return response ?? env.ASSETS.fetch(request);
  },
};
