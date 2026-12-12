/**
 * Reader counts for Precrease posts (M3a.3, decision 37): views, reads to the end, "this
 * helped", and shares (the share sheet used, ADR 0011). Public from day one, counted per post and nothing else: no cookies, no IDs, no IPs
 * stored. The IP is used only by the rate limiter, in memory, for a minute, so one visitor can't
 * inflate a post's numbers.
 *
 * This module is the whole API, written against two small interfaces (a store and a limiter) so
 * unit tests can run it without Cloudflare. worker/index.ts wires it to D1 and the rate-limiting
 * binding.
 *
 *   GET  /api/stats/<slug>          → { views, reads, helped, shared }, cached for a minute
 *   POST /api/stats/<slug>/<event>  → 204; event is view, read, helped or share
 */

import { fromThisSite, json, visitor, type Limiter } from './http';

export type { Limiter } from './http';

export const EVENTS = ['view', 'read', 'helped', 'share'] as const;
export type ReaderEvent = (typeof EVENTS)[number];

export interface Counts {
  views: number;
  reads: number;
  helped: number;
  shared: number;
}

/** Where counts live. D1 in production, a Map in tests. */
export interface CountStore {
  get(slug: string): Promise<Counts>;
  add(slug: string, event: ReaderEvent): Promise<void>;
}

export interface Deps {
  store: CountStore;
  limiter: Limiter;
  /** Whether a post with this slug is published (its page exists). */
  postExists(slug: string): Promise<boolean>;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROUTE = /^\/api\/stats\/([^/]+)(?:\/([^/]+))?$/;

/** Handles /api/stats/*; returns null for any other path, so the caller can serve assets. */
export const handleStats = async (request: Request, deps: Deps): Promise<Response | null> => {
  const url = new URL(request.url);
  const match = ROUTE.exec(url.pathname);
  if (!match) return null;
  const [, slug = '', event] = match;
  if (!SLUG.test(slug) || slug.length > 120) return json({ error: 'Unknown post.' }, 404);
  return event === undefined ? readCounts(request, slug, deps) : countEvent(request, slug, event, deps);
};

/** GET a post's totals. */
const readCounts = async (request: Request, slug: string, deps: Deps): Promise<Response> => {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return json({ error: 'Use GET.' }, 405, { Allow: 'GET, HEAD' });
  if (!(await deps.postExists(slug))) return json({ error: 'Unknown post.' }, 404);
  return json(await deps.store.get(slug), 200, { 'Cache-Control': 'public, max-age=60' });
};

/** POST one event: a view, a read, a "this helped" or a share. */
const countEvent = async (request: Request, slug: string, event: string, deps: Deps): Promise<Response> => {
  if (!isEvent(event)) return json({ error: 'Unknown event.' }, 404);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'POST' });
  if (!fromThisSite(request, new URL(request.url))) return json({ error: 'Not allowed.' }, 403);
  if (!(await deps.postExists(slug))) return json({ error: 'Unknown post.' }, 404);
  if (!(await deps.limiter.allow(`${visitor(request)}:${slug}`)))
    return json({ error: 'Too many requests.' }, 429);
  await deps.store.add(slug, event);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
};

const isEvent = (value: string): value is ReaderEvent => (EVENTS as readonly string[]).includes(value);

/** Column per event, so a request can never name a column itself. */
export const COLUMN: Record<ReaderEvent, keyof Counts> = {
  view: 'views',
  read: 'reads',
  helped: 'helped',
  share: 'shared',
};
