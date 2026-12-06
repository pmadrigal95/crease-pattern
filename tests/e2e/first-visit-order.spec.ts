import { expect, test, type Page } from '@playwright/test';
import { quietFor } from '../support/time';

// A first visit asks for one thing at a time (src/scripts/lang.ts): the paper invitation
// (PaperScene.astro) first, then the first-visit help (first-tip.ts), and only then the suggestion
// to read the page in the browser's language.
test.use({ storageState: { cookies: [], origins: [] }, locale: 'es-CR' });

const ready = { timeout: 15_000 };
const invite = (page: Page) => page.locator('[data-paper-invite]');
const help = (page: Page) => page.locator('.cm-card');
const hint = (page: Page) => page.locator('[data-lang-suggest]');

for (const size of [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 375, height: 812 } },
]) {
  test(`on the home page, ${size.name}: the invitation, then the help, then the language`, async ({
    page,
  }) => {
    await page.setViewportSize(size.viewport);
    await page.goto('/');
    await page.waitForLoadState('load');
    await expect(invite(page)).toBeVisible();
    // The first scroll and the suggestion's own wait would show it; the invitation is still out.
    await page.mouse.wheel(0, 120);
    await quietFor(page, 9000);
    await expect(hint(page)).toBeHidden();
    await expect(help(page)).toHaveCount(0);

    await invite(page).locator('[data-invite-later]').click();
    await expect(invite(page)).toHaveCount(0);
    // The walkthrough's first stop where the figure is in view (both sizes here).
    await expect(help(page)).toBeVisible(ready);
    await quietFor(page, 2000);
    await expect(hint(page)).toBeHidden();
    await help(page).getByRole('button', { name: 'Skip' }).click();
    await expect(help(page)).toHaveCount(0);
    await expect(hint(page)).toBeVisible(ready);
    await expect(help(page)).toHaveCount(0);
  });
}

test('elsewhere, the tip beside Inspect comes before the language', async ({ page }) => {
  await page.goto('/about');
  await page.mouse.wheel(0, 300);
  await expect(help(page)).toBeVisible(ready);
  await quietFor(page, 1500);
  await expect(hint(page)).toBeHidden();
  await help(page).getByRole('button', { name: 'Not now' }).click();
  await expect(hint(page)).toBeVisible(ready);
});
