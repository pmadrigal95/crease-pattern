import { expect, test } from '@playwright/test';

// Where Precrease by email is offered (M8 plan, "Newsletter: how it invites"): the sheet at the end
// of each post and of the index, "Want the next one?" once "This helped" is pressed, a line in the
// home page's Precrease block, a quiet footer link, and an action in the command menu. Nothing
// else: no pop-ups, no banners.

const post = '/precrease/the-work-before-the-shape';
const api = '**/api/stats/the-work-before-the-shape';
const sheet = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Precrease, in your inbox' });

test('a post ends with the sheet, and "This helped" points to it', async ({ page }) => {
  await page.route(api, (route) => route.fulfill({ json: { views: 3, reads: 2, helped: 1 } }));
  await page.route(`${api}/*`, (route) => route.fulfill({ status: 204 }));
  await page.goto(post);
  await expect(sheet(page)).toHaveCount(1);
  const next = page.getByRole('link', { name: 'Want the next one? Get it by email.' });
  await expect(next).toBeHidden();

  await page.getByRole('button', { name: /This helped/ }).click();
  await expect(next).toBeVisible();
  await next.click();
  await expect(page).toHaveURL(/#newsletter$/);
  await expect(sheet(page)).toBeInViewport();
});

test('the Precrease index ends with the sheet', async ({ page }) => {
  await page.goto('/precrease');
  await expect(sheet(page)).toHaveCount(1);
});

test('the home page and the footer link to the subscribe page, in the page’s language', async ({ page }) => {
  await page.goto('/es');
  await expect(
    page.locator('#precrease').getByRole('link', { name: 'Recibir cada ensayo por correo' }),
  ).toHaveAttribute('href', '/es/precrease/subscribe');
  await expect(page.locator('footer').getByRole('link', { name: 'Precrease por correo' })).toHaveAttribute(
    'href',
    '/es/precrease/subscribe',
  );
  // The home page itself carries no sheet: it invites, and the form lives on Precrease.
  await expect(page.locator('[data-newsletter]')).toHaveCount(0);
});

test('the command menu takes the reader to the subscribe page', async ({ page }) => {
  await page.goto('/about');
  await page.keyboard.press('Control+K');
  await page.locator('dialog.cmdk input[role="combobox"]').fill('by email');
  await page.getByRole('option', { name: /Get Precrease by email/ }).click();
  await expect(page).toHaveURL(/\/precrease\/subscribe$/);
});
