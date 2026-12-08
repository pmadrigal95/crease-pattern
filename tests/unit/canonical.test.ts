import { describe, expect, test } from 'vitest';
import site from '../../site.config';
import { CANONICAL_ORIGIN, FORMER_HOST, redirectToCanonical } from '../../worker/canonical';

// The former workers.dev host moves to the domain (ADR 0009), run without Cloudflare.
const ask = (url: string, method = 'GET') => redirectToCanonical(new Request(url, { method }));

describe('the former host', () => {
  test('moves a page for good, keeping its path and query', () => {
    const moved = ask(`https://${FORMER_HOST}/precrease/the-work-before-the-shape?ref=cv`);
    expect(moved?.status).toBe(301);
    expect(moved?.headers.get('location')).toBe(
      'https://pablomadrigal.dev/precrease/the-work-before-the-shape?ref=cv',
    );
  });

  test('moves a HEAD the same way', () => {
    expect(ask(`https://${FORMER_HOST}/`, 'HEAD')?.status).toBe(301);
  });

  test('lets a POST through, so the reader counts never lose a body on the way', () => {
    expect(ask(`https://${FORMER_HOST}/api/stats/a-post/view`, 'POST')).toBeNull();
  });
});

describe('every other host', () => {
  test.each([
    'https://pablomadrigal.dev/work',
    'https://feat-x-crease-pattern.pablomadrigal-1995.workers.dev/',
    'http://localhost:4321/',
  ])('is served as it is: %s', (url) => {
    expect(ask(url)).toBeNull();
  });
});

describe('the Worker and the site config', () => {
  test('name the same origin', () => {
    expect(CANONICAL_ORIGIN).toBe(site.url);
  });

  test('count visits on the domain only, never on the host that moves', () => {
    expect(site.webAnalytics.hosts).toEqual([new URL(CANONICAL_ORIGIN).hostname]);
    expect(site.webAnalytics.hosts).not.toContain(FORMER_HOST);
  });
});
