import { expect, test, type Page } from '@playwright/test';

// Layout fixes from the M8 responsive review (portfolio-discovery/44-responsive.md): each test
// holds one place that used to widen, clip or overlap at a real device size.

/** How far the page reaches past the window (the body clips it, so this is content lost). */
const spill = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the masthead keeps the full window while the Inspector is open', async ({ page }) => {
  for (const width of [768, 812, 1024, 1180]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/es');
    await page.locator('.mast .inspect').click();
    await expect(page.locator('#pm-inspector')).toBeVisible();
    const row = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
      const nav = document.querySelector('.mast nav');
      const me = box('.mast .me');
      const acts = box('.mast .acts');
      const menu = box('.mast nav');
      if (!nav || !me || !acts || !menu) throw new Error('No masthead');
      return {
        mast: box('.mast')?.width ?? 0,
        menuHidden: nav.scrollWidth - nav.clientWidth,
        // Each part ends before the next begins: no word sits on another.
        meToMenu: menu.left - me.right,
        menuToActs: acts.left - menu.right,
      };
    });
    expect(row.mast, `masthead width at ${width}px`).toBe(width);
    expect(row.menuHidden, `menu cut off at ${width}px`).toBe(0);
    expect(row.meToMenu, `name over the menu at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(row.menuToActs, `menu over the actions at ${width}px`).toBeGreaterThanOrEqual(0);
  }
});

test('a post table scrolls in its own frame on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/es/precrease/cuando-los-hilos-valen-la-pena', '/precrease/when-threads-pay-off']) {
    await page.goto(path);
    expect(await spill(page), path).toBeLessThanOrEqual(0);
    const frame = page.locator('.prose .table-scroll').first();
    await expect(frame).toHaveAttribute('role', 'region');
    await expect(frame).toHaveAttribute('tabindex', '0');
    await expect(frame).toHaveAccessibleName(/.+/);
    // The last column is reachable: scrolled to the end, the frame shows the table's right edge.
    const end = await frame.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      const table = el.querySelector('table')?.getBoundingClientRect();
      return { table: table?.right ?? Infinity, frame: el.getBoundingClientRect().right };
    });
    expect(end.table).toBeLessThanOrEqual(end.frame + 1);
  }
  // On a wide screen the table fits, so the frame is no tab stop.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('.prose .table-scroll').first()).not.toHaveAttribute('tabindex', '0');
});

test('topic map counts stay on screen in Spanish at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/es/precrease/map');
  expect(await spill(page)).toBeLessThanOrEqual(0);
  const widest = await page.evaluate(() =>
    Math.max(...[...document.querySelectorAll('.tree .count')].map((c) => c.getBoundingClientRect().right)),
  );
  expect(widest).toBeLessThanOrEqual(320);
});

test('the contact postcard never widens a tablet or a landscape phone', async ({ page }) => {
  const sizes: [number, number][] = [
    [768, 1024],
    [812, 375],
    [900, 700],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    // Before it lands (still turned) and after.
    expect(await spill(page), `before it lands at ${width}px`).toBeLessThanOrEqual(0);
    await page.locator('.postcard').scrollIntoViewIfNeeded();
    await expect(page.locator('.postcard')).toHaveClass(/arrived/);
    expect(await spill(page), `landed at ${width}px`).toBeLessThanOrEqual(0);
  }
});
