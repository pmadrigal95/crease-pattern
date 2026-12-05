import { expect, test, type Page } from '@playwright/test';

// "Pick up where you left off" (PostResume.astro): leaving a post halfway remembers the section,
// coming back offers it, and reading to the end or dismissing forgets it.

const post = '/precrease/when-threads-pay-off';
const resume = '[data-resume]';

/** Scrolls so `index`'s h2 is near the top, then hides the page as leaving it would. */
const leaveAt = async (page: Page, index: number) => {
  const id = await page.locator('.prose h2[id]').nth(index).getAttribute('id');
  await page.evaluate((h) => {
    document.getElementById(h!)!.scrollIntoView({ block: 'start' });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, id);
  return id!;
};

const saved = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('pm.reading') ?? '{}') as Record<string, { id: string }>,
  );

test('a first read shows nothing and writes nothing until the reader leaves', async ({ page }) => {
  await page.goto(post);
  await expect(page.locator(resume)).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('pm.reading'))).toBeNull();
});

test('leaving halfway offers that section next time, and its link goes there', async ({ page }) => {
  await page.goto(post);
  const id = await leaveAt(page, 2);
  expect((await saved(page))[post]?.id).toBe(id);

  await page.goto(post);
  const go = page.locator(`${resume} a`);
  await expect(page.locator(resume)).toBeVisible();
  await expect(go).toHaveAttribute('href', `#${id}`);
  await expect(go).toContainText((await page.locator(`#${id}`).textContent())!.trim());
  await go.click();
  await expect(page).toHaveURL(new RegExp(`#${id}$`));
  await expect(page.locator(resume)).toBeHidden();
});

test('Dismiss forgets the section', async ({ page }) => {
  await page.goto(post);
  await leaveAt(page, 1);
  await page.goto(post);
  await page.locator(`${resume} button`).click();
  await expect(page.locator(resume)).toBeHidden();
  expect((await saved(page))[post]).toBeUndefined();
});

test('reaching the end of the post forgets it', async ({ page }) => {
  await page.goto(post);
  await leaveAt(page, 1);
  await page.goto(post);
  await page.locator('[data-readers]').scrollIntoViewIfNeeded();
  await expect.poll(async () => (await saved(page))[post]).toBeUndefined();
});

test('the Spanish edition speaks Spanish', async ({ page }) => {
  const es = '/es/precrease/cuando-los-hilos-valen-la-pena';
  await page.goto(es);
  await leaveAt(page, 1);
  await page.goto(es);
  await expect(page.locator(resume)).toContainText('Sigue donde te quedaste');
  await expect(page.locator(`${resume} button`)).toHaveAccessibleName('Olvidar dónde me quedé');
});
