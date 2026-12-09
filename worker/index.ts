/**
 * The site's Worker. Everything is static (dist/) and served as assets; this code runs first only
 * for pages and /api/*, never for the hashed files beside them (wrangler.jsonc,
 * assets.run_worker_first). It moves the former workers.dev host to the domain
 * (worker/canonical.ts), answers the reader counts of Precrease posts (worker/stats.ts) and the
 * newsletter's subscribe, confirm and leave (worker/newsletter.ts). No npm dependencies on
 * purpose: the deploy job bundles this file on its own, next to the Cloudflare token, without
 * installing anything.
 */
import { redirectToCanonical } from './canonical';
import { d1Counts, d1Subscribers, type D1Database } from './d1';
import type { Limiter } from './http';
import { resendMailer } from './mail';
import { handleNewsletter, type Mailer } from './newsletter';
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
}

/** Without RESEND_API_KEY nothing can be mailed, so the newsletter stays closed (503). */
const noMail: Mailer = {
  sendConfirmation: async () => {
    throw new Error('RESEND_API_KEY is not set.');
  },
};

export default {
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
