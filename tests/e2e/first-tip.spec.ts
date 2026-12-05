import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from '../support/axe';
import { quietFor } from '../support/time';

// First-visit help (src/components/site/first-tip.ts): once per visitor, after their first
// interaction. On the home page the walkthrough starts on its own, quietly; anywhere else a tip
// beside Inspect offers it. Neither takes focus.
const ready = { timeout: 15_000 };
const tip = '.cm-card';
// A first visit: nothing remembered (the suite's other files start with the tip already seen).
test.use({ storageState: { cookies: [], origins: [] } });

test('it shows on its own a few seconds after the page loads, even without an interaction', async ({
  page,
}) => {
  await page.goto('/about');
  await page.waitForLoadState('load');
  // Nothing during the load itself.
  await expect(page.locator(tip)).toHaveCount(0);
  await expect(page.locator(tip)).toContainText('See how this site is built', ready);
});

test('a resting pointer is not an interaction, a real move is', async ({ page }) => {
  await page.goto('/work');
  await page.evaluate(() =>
    document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5 })),
  );
  await quietFor(page, 1600); // a move with no movement isn't the visitor: no tip
  await expect(page.locator(tip)).toHaveCount(0);
  await page.mouse.move(200, 200);
  await page.mouse.move(260, 240);
  await expect(page.locator(tip)).toBeVisible({ timeout: 3000 });
});

test('after the first interaction it points at Inspect, without taking focus, and only once', async ({
  page,
}) => {
  await page.goto('/about');
  await page.mouse.wheel(0, 300);
  await expect(page.locator(tip)).toBeVisible(ready);
  await expect(page.locator(tip)).toContainText('See how this site is built');
  await expect(page.locator(`${tip} h2`)).not.toBeFocused();
  await expect(page.locator('.cm-ring')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('pm.tips'))).toBe('1');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.locator(tip)).toHaveCount(0);

  await page.goto('/work');
  await page.mouse.wheel(0, 300);
  await quietFor(page, 3000); // no tip
  await expect(page.locator(tip)).toHaveCount(0);
});

test('on the home page the walkthrough starts on its own, quietly, and can be skipped', async ({ page }) => {
  // The paper scene already answered (paper-scene.spec.ts covers it handing over to this help).
  await page.addInitScript(() => localStorage.setItem('pm.paper', 'skipped'));
  await page.goto('/');
  await page.mouse.wheel(0, 120);
  await expect(page.locator(tip)).toContainText('1 of 7', ready);
  await expect(page.locator('.cm-ring')).toHaveCount(1);
  await expect(page.locator(`${tip} h2`)).not.toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem('pm.tips'))).toBe('1');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator(tip)).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('pm.walkthrough'))).toBeNull();
});

test('"Take the walkthrough" starts it at its first stop', async ({ page }) => {
  await page.goto('/work');
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Take the walkthrough' }).click(ready);
  await expect(page.locator(tip)).toContainText('1 of 7', ready);
  await expect(page.locator(`${tip} h2`)).toHaveText('The figure is the interface');
});

test('the tip has no axe violations, in Spanish too', async ({ page }) => {
  await page.goto('/es/about');
  await page.mouse.wheel(0, 200);
  await expect(page.locator(tip)).toContainText('Mira cómo está hecho este sitio', ready);
  // Measure the card as it rests, not while it unfolds in.
  await page
    .locator(tip)
    .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  await expectNoAxeViolations(page, tip);
});
