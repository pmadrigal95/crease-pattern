import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from '../support/axe';
import { dwell, quietFor } from '../support/time';

// "Choose your paper": on a first visit the three papers lie in the home page's hero
// (PaperOffer.astro), in the figure's place, until the visitor answers; pressing one opens the
// scene (PaperScene.astro, paper-scene.ts) with that paper in front. The masthead opens the scene
// on any page, at any time.
test.use({ storageState: { cookies: [], origins: [] } });

const scene = (page: Page) => page.getByRole('dialog', { name: 'Choose your paper' });
const offer = (page: Page) => page.getByRole('group', { name: 'Choose your paper' });
const figure = (page: Page) => page.locator('.hero [data-hero-fold]');
const said = (page: Page) => scene(page).locator('[data-line]');
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
/** The visitor presses one of the hero's papers (Contour lines unless named). */
const opened = async (page: Page, paper = 'Contour lines') => {
  await offer(page).getByRole('button', { name: paper, exact: true }).click();
  await expect(scene(page)).toBeVisible({ timeout: 15_000 });
};
/** Answered: the hero shows its figure, and no scene comes. */
const answered = async (page: Page) => {
  await page.waitForLoadState('load');
  await expect(offer(page)).toBeHidden();
  await expect(figure(page)).toBeVisible();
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

test('a first visit finds the papers in the hero, never a dialog, and pressing one opens the scene on it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(offer(page)).toBeVisible();
  await expect(offer(page)).toContainText("Hi, I'm Pablo");
  await expect(figure(page)).toBeHidden();
  await quietFor(page, 3_000);
  await expect(scene(page)).toHaveCount(0);
  await opened(page, 'Washi & asagi');
  const washi = scene(page).getByRole('radio', { name: /Washi & asagi/ });
  await expect(washi).toHaveAttribute('aria-checked', 'true');
  await expect(said(page)).toContainText('The crane signs it');
  await expect(scene(page).getByText('Pablo Madrigal', { exact: true })).toBeVisible();
});

test('the offer and the open scene pass axe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(offer(page)).toBeVisible();
  await expectNoAxeViolations(page);
  await opened(page);
  await expectNoAxeViolations(page);
});

test('the offer waits for a visitor who lands elsewhere first, and not for one who has answered', async ({
  page,
}) => {
  await page.goto('/about');
  await expect(page.locator('html')).toHaveAttribute('data-paper-offer', '');
  await page.goto('/');
  await expect(offer(page)).toBeVisible();
  await page.evaluate(() => localStorage.setItem('pm.direction', 'washi-asagi'));
  await page.reload();
  await answered(page);
});

test('"Keep …" answers it for good, and the figure takes its place without moving the page', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
  const side = await page.locator('.hero-side').boundingBox();
  await offer(page).getByRole('button', { name: 'Keep Contour lines' }).click();
  await answered(page);
  expect(await stored(page, 'pm.paper')).toBe('skipped');
  expect(await page.getByRole('heading', { level: 1 }).boundingBox()).toEqual(heading);
  expect(await page.locator('.hero-side').boundingBox()).toEqual(side);
  await page.reload();
  await answered(page);
});

test('the page holds still while the offer loads', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('load');
  await quietFor(page, 1_000);
  const shift = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) total += (entry as unknown as { value: number }).value;
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => done(total), 100);
      }),
  );
  expect(shift).toBeLessThan(0.01);
});

test('Esc skips it for good, keeping the identity and the page as it was', async ({ page }) => {
  await page.goto('/');
  await opened(page);
  await page.keyboard.press('Escape');
  await expect(scene(page)).toHaveCount(0);
  expect(await stored(page, 'pm.paper')).toBe('skipped');
  expect(await stored(page, 'pm.direction')).toBeNull();
  await pageIntact(page);
  await answered(page);
  await page.reload();
  await answered(page);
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
  await answered(page);
});

test('while it asks, a pointer passing over another paper changes neither the question nor the choice', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await opened(page);
  const contours = scene(page).getByRole('radio', { name: /Contour lines/ });
  const basalt = scene(page).getByRole('radio', { name: /Basalt & glacier/ });
  await contours.click();
  await expect(said(page)).toHaveText('Keep Contour lines?');
  await basalt.hover();
  await expect(contours).toHaveAttribute('aria-checked', 'true');
  await expect(basalt).toHaveAttribute('aria-checked', 'false');
  await expect(said(page)).toHaveText('Keep Contour lines?');
  await scene(page)
    .getByRole('button', { name: /Yes, I'll take/ })
    .click();
  await expect(scene(page)).toHaveCount(0, { timeout: 10_000 });
  expect(await stored(page, 'pm.direction')).toBe('contour-lines');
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
  await offer(page).getByRole('button', { name: 'Contour lines', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(scene(page)).toBeVisible({ timeout: 15_000 });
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

test('on a phone the paper pressed is the one in the middle, one tap to choose', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/es');
  await page
    .getByRole('group', { name: 'Escoge tu papel' })
    .getByRole('button', { name: 'Basalto y glaciar' })
    .click();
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

test.describe('for a returning visitor', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/about');
    await page.evaluate(() => {
      localStorage.setItem('pm.paper', 'chosen');
      localStorage.setItem('pm.direction', 'basalt-glacier');
      localStorage.setItem('pm.tips', '1');
    });
  });

  test('the masthead opens the scene on any page, and leaving keeps the answer they gave', async ({
    page,
  }) => {
    await page.reload();
    await page.locator('.mast [data-paper-open]').click();
    await expect(scene(page)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(scene(page)).toHaveCount(0);
    expect(await stored(page, 'pm.paper')).toBe('chosen');
    await expect(page.locator('html')).toHaveAttribute('data-direction', 'basalt-glacier');
  });

  test('on a phone, the command menu opens it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    await page.getByRole('button', { name: 'Search and commands' }).click();
    await page.locator('dialog.cmdk input[role="combobox"]').fill('Choose your paper');
    await expect(page.locator('dialog.cmdk [role="option"][aria-selected="true"]')).toHaveText(
      /Choose your paper/,
    );
    await page.keyboard.press('Enter');
    await expect(scene(page)).toBeVisible({ timeout: 15_000 });
  });
});
