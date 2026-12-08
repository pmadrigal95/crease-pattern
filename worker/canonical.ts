/**
 * The site lived on workers.dev before it had its own domain. Links to that host may still be
 * around (a shared post, a CV), so a page asked for there moves for good to the same path and
 * query on the domain. Preview hosts (`<alias>-crease-pattern.…workers.dev`) are other hostnames and stay
 * as they are. Kept here rather than read from site.config.ts so the Worker bundles on its own;
 * tests/unit/canonical.test.ts checks the two agree.
 */
export const CANONICAL_ORIGIN = 'https://pablomadrigal.dev';
export const FORMER_HOST = 'crease-pattern.pablomadrigal-1995.workers.dev';

/** Only reading is moved: a POST to the old /api would lose its body on the way. */
const MOVABLE = new Set(['GET', 'HEAD']);

export const redirectToCanonical = (request: Request): Response | null => {
  const url = new URL(request.url);
  if (url.hostname !== FORMER_HOST || !MOVABLE.has(request.method)) return null;
  return Response.redirect(`${CANONICAL_ORIGIN}${url.pathname}${url.search}`, 301);
};
