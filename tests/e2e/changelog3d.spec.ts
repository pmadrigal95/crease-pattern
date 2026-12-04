import type { Page } from '@playwright/test';
import { expect, softwareGl, test } from '../support/software-gl';
import { holdStill } from '../support/hold-still';
import { expectNoAxeViolations } from '../support/axe';
import { rememberChoice } from '../support/identity';
import { quietFor } from '../support/time';

// The changelog's 3D relief (src/components/site/ExpeditionRelief.astro, changelog3d.ts): on a wide
// screen whose device can run it, the map's drawing gives way to the places as paper models of
// their real terrain; everyone else keeps the drawing, and downloads nothing for the 3D.
const map = '.expedition';
const ready = { timeout: 20_000 };
const relief3d = /\/_astro\/(changelog3d|three\.module)\.|-dem\.[\w-]+\.bin/;

// CI has no GPU: SwiftShader gives software WebGL2, and these scripts decide what the capability
// check sees (it turns software rendering away on purpose, for real visitors).
test.describe.configure({ mode: 'default', timeout: 90_000 });
test.use(softwareGl('changelog3d'));
const withGl = (page: Page) =>
  page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: object,
    ) {
      return getContext.call(this, type, { ...options, failIfMajorPerformanceCaveat: false });
    } as typeof getContext;
  });
const withoutGl = (page: Page) =>
  page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: object,
    ) {
      return type === 'webgl2' ? null : getContext.call(this, type, options);
    } as typeof getContext;
  });
const open = async (page: Page) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/changelog');
};
const place = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Map of the volcanoes behind each release' }).getByRole('button', { name });

test('on a capable device the relief replaces the drawing and stands on now', async ({ page }) => {
  await withGl(page);
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`Content Security Policy violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  await open(page);
  await expect(page.locator(map)).toHaveClass(/relief-on/, ready);
  await expect(page.locator(`${map} canvas`)).toHaveCount(1);
  await expect(page.locator(`${map} svg.drawing`).first()).toBeHidden();
  await expect(page.getByText(/^Real relief from Copernicus GLO-30/)).toBeVisible();
  // It stands on the Irazú, now.
  await expect(place(page, 'Irazú')).toHaveAttribute('aria-pressed', 'true', ready);
  await expect(page.locator(`${map} [data-era="3"]`)).toBeVisible();
  await expect(page.locator(`${map} [data-era="0"]`)).toBeHidden();
  expect(problems).toEqual([]);
});

// The drawing never shows first and then swaps (restore-identity.ts marks the device before the
// first paint): the relief's readout holds the place, on now, and the models rise into it.
test('on a capable device the relief holds the map from the first paint, on now', async ({ page }) => {
  await withGl(page);
  await page.addInitScript(() => {
    const seen = { drawing: '', pressed: [] as string[] };
    Object.assign(window, { seen });
    document.addEventListener('DOMContentLoaded', () => {
      const drawing = document.querySelector('.expedition svg.drawing.wide');
      seen.drawing = drawing ? getComputedStyle(drawing).visibility : 'none';
      new MutationObserver((changes) => {
        for (const c of changes)
          if (c.target instanceof HTMLElement && c.target.getAttribute('aria-pressed') === 'true')
            seen.pressed.push(c.target.textContent?.trim() ?? '');
      }).observe(document.body, { subtree: true, attributeFilter: ['aria-pressed'] });
    });
  });
  await open(page);
  await expect(page.locator(map)).toHaveClass(/relief-on/, ready);
  await quietFor(page, 1_500); // Base camp is never pressed: the relief opens on now
  const seen = await page.evaluate(
    () => (window as unknown as { seen: { drawing: string; pressed: string[] } }).seen,
  );
  expect(seen.drawing).toBe('hidden');
  expect(seen.pressed).not.toContain('Base camp');
  await expect(place(page, 'Irazú')).toHaveAttribute('aria-pressed', 'true');
});

test('a name or a step centres a place, and says where it is', async ({ page }) => {
  await withGl(page);
  await open(page);
  await expect(place(page, 'Irazú')).toHaveAttribute('aria-pressed', 'true', ready);
  await page.getByRole('button', { name: 'Previous place' }).click();
  await expect(page.locator(`${map} [data-relief-live]`)).toHaveText('v2 Turrialba, 3,340 m, 2021 – 2024');
  await expect(page.locator(`${map} [data-era="2"]`)).toBeVisible();
  await place(page, 'Base camp').click();
  await expect(page.locator(`${map} [data-relief-live]`)).toHaveText(/^v0 Base camp, 1,435 m/);
  await page.getByRole('button', { name: 'Previous place' }).click();
  await expect(place(page, 'Irazú')).toHaveAttribute('aria-pressed', 'true');
});

test('the place in view links to its release notes', async ({ page }) => {
  await withGl(page);
  await open(page);
  await expect(place(page, 'Irazú')).toHaveAttribute('aria-pressed', 'true', ready);
  await page.locator(`${map} [data-era="3"] .tag a`).click();
  await expect(page).toHaveURL(/#release-3$/);
});

test('without WebGL the drawing stays and nothing for the relief downloads', async ({ page }) => {
  await withoutGl(page);
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  await open(page);
  await page.locator(map).scrollIntoViewIfNeeded();
  await expect.poll(() => requested.some((url) => /scene3d-support\./.test(url)), ready).toBe(true);
  await quietFor(page, 1_000); // the relief never comes up
  await expect(page.locator(`${map} svg.drawing.wide`)).toBeVisible();
  await expect(page.locator(`${map} [data-relief]`)).toBeHidden();
  expect(requested.filter((url) => relief3d.test(url))).toEqual([]);
});

test('reduced motion and phones keep the drawing', async ({ browser }) => {
  for (const options of [{ reducedMotion: 'reduce' as const }, { viewport: { width: 375, height: 812 } }]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await withGl(page);
    const requested: string[] = [];
    page.on('request', (r) => requested.push(r.url()));
    await page.goto('/changelog');
    await page.locator(map).scrollIntoViewIfNeeded();
    await quietFor(page, 1_500); // the relief never comes up
    await expect(page.locator(map)).not.toHaveClass(/relief-on/);
    expect(requested.filter((url) => relief3d.test(url))).toEqual([]);
    await context.close();
  }
});

test('the relief takes the drawing’s place at its size, so nothing on the page moves', async ({ page }) => {
  await withGl(page);
  await open(page);
  const drawing = page.locator(`${map} .drawing.wide`);
  const before = await drawing.boundingBox();
  const caption = await page.locator(`${map} figcaption`).boundingBox();
  await expect(page.locator(map)).toHaveClass(/relief-on/, ready);
  const relief = await page.locator(`${map} [data-relief]`).boundingBox();
  expect(relief?.width).toBeCloseTo(before?.width ?? 0, 0);
  expect(relief?.height).toBeCloseTo(before?.height ?? 0, 0);
  expect((await page.locator(`${map} figcaption`).boundingBox())?.y).toBeCloseTo(caption?.y ?? 0, 0);
  // The drawing fades out under it and then leaves the page's reading order.
  await expect(drawing).toBeHidden();
});

for (const theme of ['light', 'dark'] as const) {
  test(`the relief has no axe violations · ${theme}`, async ({ page }) => {
    await withGl(page);
    await rememberChoice(page, { theme: theme });
    await open(page);
    await expect(place(page, 'Irazú')).toHaveAttribute('aria-pressed', 'true', ready);
    await holdStill(page);
    await expectNoAxeViolations(page, map);
  });
}
