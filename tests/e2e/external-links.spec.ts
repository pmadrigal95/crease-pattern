import { expect, test } from '@playwright/test';
import site from '../../site.config';

// Links that leave the site open in a new tab and say so to screen readers (src/lib/external-links.ts,
// applied to every page by src/middleware.ts); the site's own links keep the same tab.

test('every page opens outside links in a new tab, and its own links in the same one', async ({
  request,
}) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(pages.length).toBeGreaterThan(10);
  const own = new URL(site.url).host;
  for (const path of pages) {
    const html = await (await request.get(path)).text();
    for (const [tag, href] of html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)) {
      const external = /^https?:\/\//.test(href!) && new URL(href!).host !== own;
      if (external) {
        expect(tag, path).toContain('target="_blank"');
        expect(tag, path).toMatch(/rel="[^"]*noopener/);
      } else if (!external) expect(tag, path).not.toContain('target="_blank"');
    }
  }
});

test('the note for screen readers is in the page language', async ({ page }) => {
  await page.goto('/es/about');
  const linkedin = page.locator('footer a[href*="linkedin.com"]').first();
  await expect(linkedin).toHaveAttribute('target', '_blank');
  await expect(linkedin).toHaveAccessibleName(/se abre en una pestaña nueva/);
  await page.goto('/about');
  await expect(page.locator('footer a[href*="linkedin.com"]').first()).toHaveAccessibleName(
    /opens in a new tab/,
  );
});
