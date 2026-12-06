import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from '../support/axe';
import { dwell, quietFor } from '../support/time';

// "Choose your paper" (src/components/site/PaperScene.astro, paper-scene.ts): the home page's
// first-visit scene, offered by an invitation the visitor opens. Only on the home page, only on a
// first visit, never again once answered.
test.use({ storageState: { cookies: [], origins: [] } });

const scene = (page: Page) => page.getByRole('dialog', { name: 'Choose your paper' });
const invite = (page: Page) => page.getByRole('complementary', { name: 'Choose your paper' });
const said = (page: Page) => scene(page).locator('[data-line]');
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
/** The visitor opens it from the invitation, which shows once the page has loaded. */
const opened = async (page: Page) => {
  await invite(page)
    .getByRole('button', { name: /Choose your paper/ })
    .click({ timeout: 15_000 });
  await expect(scene(page)).toBeVisible({ timeout: 15_000 });
};
/** Not offered: no invitation, no scene. */
const notComing = async (page: Page) => {
  await page.waitForLoadState('load');
  await expect(page.locator('[data-paper-invite]')).toHaveCount(0);
  await expect(scene(page)).toHaveCount(0);
};
/** The page as it was before the scene: none of the scene's rules reach it once it has gone. */
const pageIntact = async (page: Page) => {
  await expect(page.locator('dialog.paper-scene')).toHaveCount(0);
  const leak = await page.evaluate(() => ({
    sheets: document.adoptedStyleSheets.filter((s) =>
      [...s.cssRules].some((r) => r.cssText.includes('.paper-scene')),
    ).length,
    fixed: [...document.querySelectorAll('[data-paper]')].filter(
      (e) => getComputedStyle(e).position === 'fixed',
    ).length,
  }));
  expect(leak).toEqual({ sheets: 0, fixed: 0 });
  // The identities' papers ("This site, measured") are small buttons in the page, not the screen.
  const paper = await page.locator('[data-paper]').first().boundingBox();
  expect(paper!.height).toBeLessThan(200);
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
};

test('a first visit gets an invitation, never a dialog over the page, and opens it with Pablo welcoming', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForLoadState('load');
  await expect(invite(page)).toBeVisible();
  await page.mouse.wheel(0, 1_600);
  // Reading on: it tucks away, and no dialog ever opens on its own.
  await expect(invite(page)).not.toBeInViewport({ timeout: 5_000 });
  await quietFor(page, 5_000);
  await expect(scene(page)).toHaveCount(0);
  await page.mouse.wheel(0, -2_000);
  await opened(page);
  await expect(scene(page).getByRole('radio')).toHaveCount(3);
  await expect(scene(page).getByText('Pablo Madrigal', { exact: true })).toBeVisible();
  await expect(said(page)).toContainText("Hi, I'm Pablo");
  await expect(scene(page).getByText('Crease Pattern', { exact: true })).toBeVisible();
});

test('it passes axe while open', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await opened(page);
  await expectNoAxeViolations(page);
});

test('it never opens on other pages, for a returning visitor, or when the link points into the page', async ({
  page,
}) => {
  await page.goto('/about');
  await notComing(page);
  await page.goto('/#work');
  await notComing(page);
  await page.evaluate(() => localStorage.setItem('pm.direction', 'washi-asagi'));
  await page.goto('/');
  await notComing(page);
});

test('Esc skips it for good, keeping the identity and the page as it was', async ({ page }) => {
  await page.goto('/');
  await opened(page);
  await page.keyboard.press('Escape');
  await expect(scene(page)).toHaveCount(0);
  expect(await stored(page, 'pm.paper')).toBe('skipped');
  expect(await stored(page, 'pm.direction')).toBeNull();
  await pageIntact(page);
  await page.reload();
  await notComing(page);
});

test('"No thanks" on the invitation answers it for good', async ({ page }) => {
  await page.goto('/');
  await invite(page).getByRole('button', { name: 'No thanks' }).click();
  await expect(page.locator('[data-paper-invite]')).toHaveCount(0);
  expect(await stored(page, 'pm.paper')).toBe('skipped');
  await page.reload();
  await notComing(page);
});

test('if the browser closes it on its own, that counts as a skip and the scene is cleared away', async ({
  page,
}) => {
  await page.goto('/');
  await opened(page);
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('dialog.paper-scene')!.close());
  await expect(page.locator('dialog.paper-scene')).toHaveCount(0);
  expect(await stored(page, 'pm.paper')).toBe('skipped');
});

test('looking describes a paper, choosing asks once, and Yes switches the site to it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await opened(page);
  const washi = scene(page).getByRole('radio', { name: /Washi & asagi/ });
  await washi.hover();
  await expect(washi).toHaveAttribute('aria-checked', 'true');
  await expect(said(page)).toContainText('The crane signs it');
  await washi.click();
  await expect(said(page)).toHaveText('Keep Washi & asagi?');
  await scene(page).getByRole('button', { name: 'See the others' }).click();
  await expect(scene(page).getByRole('button', { name: /I'll take/ })).toBeHidden();
  await washi.click();
  await scene(page).getByRole('button', { name: "Yes, I'll take the crane" }).click();
  await expect(scene(page)).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('html')).toHaveAttribute('data-direction', 'washi-asagi');
  expect(await stored(page, 'pm.paper')).toBe('chosen');
  expect(await stored(page, 'pm.direction')).toBe('washi-asagi');
  await pageIntact(page);
  await expect(page.locator('[data-paper-invite]')).toHaveCount(0);
});

test('with motion, the reveal plays inside the screen and the page comes back whole', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await opened(page);
  await scene(page)
    .getByRole('button', { name: /I'll take/ })
    .click();
  const chosen = page.locator('.paper-scene .slot.chosen');
  await expect(chosen).toBeVisible();
  // Once it has come forward, the sheet and its stage sit fully on screen.
  await dwell(page, 900);
  const box = await chosen.locator('.stage').boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  expect(box!.y + box!.height).toBeLessThanOrEqual(812);
  await expect(scene(page)).toHaveCount(0, { timeout: 10_000 });
  await pageIntact(page);
});

test('the keyboard alone gets through it: arrows look, Enter asks, Enter says yes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await opened(page);
  await scene(page).getByRole('radio').first().focus();
  await page.keyboard.press('ArrowRight');
  const washi = scene(page).getByRole('radio', { name: /Washi & asagi/ });
  await expect(washi).toBeFocused();
  await expect(washi).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Enter');
  await expect(scene(page).getByRole('button', { name: "Yes, I'll take the crane" })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(scene(page)).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('html')).toHaveAttribute('data-direction', 'washi-asagi');
});

test('on a phone the sheet in the middle is the one offered, one tap to choose', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/es');
  await page.getByRole('complementary', { name: 'Escoge tu papel' }).getByRole('button').first().click();
  const dialog = page.getByRole('dialog', { name: 'Escoge tu papel' });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByRole('radio', { name: /Basalto y glaciar/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(dialog.getByRole('button', { name: 'Me quedo con el zorro ártico' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
  // Pablo's box keeps its size whichever sheet is in the middle.
  const talk = dialog.locator('.talk');
  const before = await talk.boundingBox();
  await dialog.getByRole('radio', { name: /Curvas de nivel/ }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole('radio', { name: /Curvas de nivel/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(await talk.boundingBox()).toEqual(before);
});

test('once answered, the first-visit help may show', async ({ page }) => {
  await page.goto('/');
  await opened(page);
  await scene(page).getByRole('button', { name: /Skip/ }).click();
  await page.mouse.wheel(0, 120);
  await expect(page.locator('.cm-card')).toBeVisible({ timeout: 15_000 });
});
