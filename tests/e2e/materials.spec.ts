import { expect, test, type Page } from '@playwright/test';

// The paper objects' material (doc 43, src/styles/materials.css): Washi's sheet and Contour's
// printed grain lie under the paper objects only; the page stays smooth, plates and thumbnails
// keep their own drawing, and Basalt has no texture.
const post = '/precrease/one-unit-thirty-shapes';

const open = async (page: Page, direction: string, theme: string) => {
  await page.addInitScript(
    ([d, t]) => {
      localStorage.setItem('pm.direction', d);
      localStorage.setItem('pm.theme', t);
    },
    [direction, theme] as const,
  );
  await page.goto(post);
  await expect(page.locator('html')).toHaveAttribute('data-direction', direction);
};
const image = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundImage);

for (const [direction, theme, tile] of [
  ['washi-asagi', 'light', 'paper-washi-light.webp'],
  ['washi-asagi', 'dark', 'paper-washi-dark.webp'],
  ['contour-lines', 'light', 'paper-contour-light.webp'],
  ['contour-lines', 'dark', 'paper-contour-dark.webp'],
] as const) {
  test(`${direction} · ${theme}: paper objects carry the material, the page stays smooth`, async ({
    page,
  }) => {
    await open(page, direction, theme);
    expect(await image(page, '.title-block')).toContain(`/textures/${tile}`);
    expect(await image(page, 'body')).toBe('none');
    expect(await image(page, '.reading .body > figure[data-inspect]')).not.toContain('paper-');
    expect(await image(page, '.post-thumb')).toBe('none');
  });
}

test('Basalt stays smooth', async ({ page }) => {
  await open(page, 'basalt-glacier', 'light');
  expect(await image(page, '.title-block')).toBe('none');
});

test('printed, the paper objects are plain', async ({ page }) => {
  await open(page, 'washi-asagi', 'light');
  await page.emulateMedia({ media: 'print' });
  expect(await image(page, '.title-block')).toBe('none');
});

test('a tile is small and only loads where there is paper', async ({ page }) => {
  const tiles: string[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/textures/paper-')) tiles.push(r.url());
  });
  await open(page, 'washi-asagi', 'light');
  await expect.poll(() => tiles.length).toBeGreaterThan(0);
  expect(new Set(tiles.map((u) => u.split('/').pop()))).toEqual(new Set(['paper-washi-light.webp']));
  const size = await page.evaluate(
    async () => (await (await fetch('/textures/paper-washi-light.webp')).blob()).size,
  );
  expect(size).toBeLessThan(30 * 1024);
});
