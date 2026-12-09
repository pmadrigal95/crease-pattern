import { expect, test } from '@playwright/test';
import { rememberChoice } from '../support/identity';

// The masthead never widens the page: above 560 px the logo, the whole menu, the language and
// Inspect share one row; on phones the menu takes a second row of its own, and still fits whole
// down to 320 px, where the bar's margins narrow to 12 px. Spanish has the longer menu, so it's
// the one that breaks first. Each width leaves a few pixels of room, since
// fonts render slightly wider on some systems (Linux in CI).

const widths = [320, 340, 359, 360, 375, 390, 430, 475, 570, 640, 725, 740, 768, 820, 1024];

for (const path of ['/es/about', '/about']) {
  test(`the masthead never widens ${path}`, async ({ page }) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(path);
      const fit = await page.evaluate(() => {
        const row = document.querySelector('.mast .wrap');
        if (!row) throw new Error('No masthead');
        const inRow = [...row.children].filter((e) => getComputedStyle(e).position !== 'fixed');
        const menu = row.querySelector('nav');
        if (!menu) throw new Error('No menu');
        return {
          page: document.documentElement.scrollWidth,
          menuHidden: menu.scrollWidth - menu.clientWidth,
          rowEnd: Math.max(...inRow.map((e) => e.getBoundingClientRect().right)),
        };
      });
      expect(fit.page, `page width at ${width}px`).toBeLessThanOrEqual(width);
      expect(fit.menuHidden, `menu cut off at ${width}px`).toBe(0);
      expect(fit.rowEnd, `masthead at ${width}px`).toBeLessThanOrEqual(width - (width < 360 ? 12 : 16));
    }
  });
}

// Basalt's plate for the current section is a light tint, too faint on its own against the bar
// (WCAG 1.4.11 asks 3:1 for the mark), so a short rule in ink sits under the word.
test('Basalt marks the current section with a rule in ink, at every width', async ({ page }) => {
  await rememberChoice(page, { direction: 'basalt-glacier' });
  for (const width of [375, 1024]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/work');
    const rule = await page.locator('.mast nav .nav-mark').evaluate((el) => {
      const after = getComputedStyle(el, '::after');
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim();
      const probe = document.createElement('span');
      probe.style.color = ink;
      document.body.append(probe);
      const inkRgb = getComputedStyle(probe).color;
      probe.remove();
      return { height: parseFloat(after.height), color: after.backgroundColor, ink: inkRgb };
    });
    expect(rule.height, `rule at ${width}px`).toBeGreaterThanOrEqual(2);
    expect(rule.color, `rule colour at ${width}px`).toBe(rule.ink);
  }
});
