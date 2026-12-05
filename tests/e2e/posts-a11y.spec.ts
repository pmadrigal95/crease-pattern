import { expect, test } from '@playwright/test';
import { themes } from '../../src/config/quality';
import { expectNoAxeViolations } from '../support/axe';
import { rememberChoice } from '../support/identity';

// Every live post, in every language, passes axe in both themes. a11y.spec.ts holds one post to
// every identity; this one follows each new post as it's published, and it's what the CI content
// lane (scripts/ci-lane.ts) runs for a pull request that only adds or edits posts.

const sections = new Set(['map', 'subscribe', 'topics', 'rss.xml']);

test('every post has no axe violations, in both themes', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const posts = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => new URL(m[1]!).pathname)
    .filter((path) => {
      const slug = /^(?:\/[a-z]{2})?\/precrease\/([^/]+)$/.exec(path)?.[1];
      return slug !== undefined && !sections.has(slug);
    });
  expect(posts.length).toBeGreaterThan(1);
  // One axe run takes a few seconds; the time allowed grows with the posts.
  test.setTimeout(posts.length * themes.length * 15_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of themes) {
    await rememberChoice(page, { theme });
    for (const path of posts) {
      await test.step(`${path} · ${theme}`, async () => {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expectNoAxeViolations(page);
      });
    }
  }
});
