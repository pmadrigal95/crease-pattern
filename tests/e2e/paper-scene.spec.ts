import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from '../support/axe';

// "Choose your paper" (src/components/site/PaperScene.astro, paper-scene.ts): the home page's
// first-visit scene. Only on the home page, only on a first visit, never again once answered.
test.use({ storageState: { cookies: [], origins: [] } });

const scene = (page: Page) => page.getByRole('dialog', { name: 'Choose your paper' });
const said = (page: Page) => scene(page).locator('[data-line]');
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
/** It opens a few seconds after the page has loaded and settled, never during the load. */
const opened = (page: Page) => expect(scene(page)).toBeVisible({ timeout: 15_000 });
/** Not coming either: the loader marks the template while the scene is on its way. */
const notComing = async (page: Page) => {
  await page.waitForLoadState('load');
  await expect(page.locator('template[data-paper-scene][data-pending]')).toHaveCount(0);
  await expect(scene(page)).toHaveCount(0);
};

test('a first visit to the home page opens it once the page has settled, with Pablo welcoming', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForLoadState('load');
  await expect(page.locator('template[data-paper-scene][data-pending]')).toHaveCount(1);
  await expect(scene(page)).toHaveCount(0);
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

test('Esc skips it for good, keeping the identity', async ({ page }) => {
  await page.goto('/');
  await opened(page);
  await page.keyboard.press('Escape');
  await expect(scene(page)).toHaveCount(0);
  expect(await stored(page, 'pm.paper')).toBe('skipped');
  expect(await stored(page, 'pm.direction')).toBeNull();
  await page.reload();
  await notComing(page);
});

test('if the browser closes it on its own, that counts as a skip and the scene is cleared away', async ({
  page,
}) => {
  await page.goto('/');
  await opened(page);
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('dialog.paper')!.close());
  await expect(page.locator('dialog.paper')).toHaveCount(0);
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
  const dialog = page.getByRole('dialog', { name: 'Escoge tu papel' });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByRole('radio', { name: /Basalto y glaciar/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(dialog.getByRole('button', { name: 'Me quedo con el zorro ártico' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
});

test('once answered, the first-visit help may show', async ({ page }) => {
  await page.goto('/');
  await opened(page);
  await scene(page).getByRole('button', { name: /Skip/ }).click();
  await page.mouse.wheel(0, 120);
  await expect(page.locator('.cm-card')).toBeVisible({ timeout: 15_000 });
});
