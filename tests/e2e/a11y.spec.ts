import { expect, test, type Page } from '@playwright/test';
import { holdStill } from '../support/hold-still';
import { auditedPages, themes } from '../../src/config/quality';
import { allVisualDirections } from '../../src/config/visual-direction';
import { expectNoAxeViolations } from '../support/axe';
import { rememberChoice } from '../support/identity';

// axe measures the settled page: mid-fade text would read as low contrast. Scroll-driven
// animations have no end to wait for, so only time-based ones (the first-load entrance) count.
const settleEntranceAnimations = async (page: Page) => {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.timeline instanceof DocumentTimeline)
        // A loop never finishes (the Work star floating, WorkModel.astro): it isn't waited for.
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
};

// Every page must pass axe in all 3 identities × 2 themes.

for (const path of auditedPages) {
  for (const direction of allVisualDirections) {
    for (const theme of themes) {
      test(`${path} has no axe violations · ${direction} · ${theme}`, async ({ page }) => {
        await rememberChoice(page, { direction: direction, theme: theme });
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-direction', direction);
        await settleEntranceAnimations(page);
        await holdStill(page);
        await expectNoAxeViolations(page);
      });
    }
  }
}

for (const path of auditedPages) {
  test(`${path} has no horizontal overflow on a 375px phone`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
}

for (const path of auditedPages) {
  test(`${path} runs with no Content Security Policy violations`, async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) violations.push(msg.text());
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        console.error(`Content Security Policy violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(violations).toEqual([]);
  });
}

for (const path of auditedPages.filter((p) => p !== '/this-page-does-not-exist')) {
  test(`${path} links to internal pages that answer 200 without a redirect`, async ({ page }) => {
    await page.goto(path);
    const hrefs = await page.$$eval('a[href^="/"]', (links) =>
      links.map((a) => a.getAttribute('href') ?? ''),
    );
    const targets = [...new Set(hrefs.map((h) => h.split('#')[0] || '/'))];
    for (const target of targets) {
      const response = await page.request.get(target, { maxRedirects: 0 });
      expect(response.status(), target).toBe(200);
    }
  });
}

test('an unknown URL answers 404 with a way home', async ({ page }) => {
  const response = await page.goto('/this-page-does-not-exist');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Back to the home page' })).toBeVisible();
  // Someone who followed an old link to a case or a post finds those sections one step away.
  const others = page.getByRole('navigation', { name: /if you came for something in particular/ });
  await expect(others.getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/work');
  await expect(others.getByRole('link', { name: 'Precrease' })).toHaveAttribute('href', '/precrease');
});

test('the main navigation marks the current page', async ({ page }) => {
  await page.goto('/changelog');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Changelog' }),
  ).toHaveAttribute('aria-current', 'page');
});
