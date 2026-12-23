import { expect, test } from '@playwright/test';

// The post page (doc 42): its branches and title block, the demos as numbered plates, the margin
// notes tied to their number, and the long components table folded to the ten most used.
const essay = '/precrease/one-unit-thirty-shapes';

test('the head places the post by its branches and keeps its facts in a title block', async ({ page }) => {
  await page.goto(essay);
  const branches = page.getByRole('list', { name: 'Topic path' });
  await expect(branches.getByRole('link').first()).toHaveAttribute('href', /\/precrease\/topics\//);
  const block = page.getByRole('region', { name: 'About this post' });
  for (const label of ['Published', 'Reading', 'History']) await expect(block).toContainText(label);
  await expect(block.getByRole('link', { name: 'Change history on GitHub' })).toHaveAttribute(
    'href',
    /\/commits\/main\/src\/content\/precrease\/one-unit-thirty-shapes\.mdx$/,
  );
});

test('each demo is a numbered plate, in the reader’s language', async ({ page }) => {
  const label = (url: string) =>
    page
      .goto(url)
      .then(() =>
        page.evaluate(
          () => getComputedStyle(document.querySelector('.body > figure[data-inspect]')!, '::after').content,
        ),
      );
  // The number comes from a CSS counter, which the computed value keeps as counter(figure).
  expect(await label(essay)).toBe('"Figure " counter(figure)');
  expect(await label('/es/precrease/una-unidad-treinta-formas')).toBe('"Figura " counter(figure)');
});

test('the components table shows the ten most used and folds the rest away', async ({ page }) => {
  await page.goto(essay);
  const table = page.locator('[data-inspect="SiteComponents"]');
  await expect(table.locator(':scope > table tbody tr')).toHaveCount(10);
  const rest = table.locator('details.rest');
  await expect(rest.locator('tbody tr').first()).toBeHidden();
  await rest.locator('summary').click();
  await expect(rest.locator('tbody tr').first()).toBeVisible();
  await expect(rest.locator('summary')).toHaveText(/^Show all \d+$/);
});

test('on a wide screen, pointing at a margin note lights up its number in the text', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(essay);
  const note = page.locator('.margin-note').first();
  await note.scrollIntoViewIfNeeded();
  const marker = note.locator('.marker');
  const before = await marker.evaluate((m) => getComputedStyle(m).backgroundColor);
  await note.locator('.note').hover();
  await expect.poll(() => marker.evaluate((m) => getComputedStyle(m).backgroundColor)).not.toBe(before);
});

test('the opening line of a post is set larger, in the serif', async ({ page }) => {
  // An essay that opens with a paragraph, and a Basic Folds post that opens with a heading.
  for (const path of ['/precrease/the-work-before-the-shape', '/precrease/git-from-scratch']) {
    await page.goto(path);
    const [opening, second] = await page.locator('.body > p:not(.post-resume)').evaluateAll((all) =>
      all.slice(0, 2).map((p) => {
        const line = getComputedStyle(p, '::first-line');
        const rest = getComputedStyle(p);
        return {
          larger: parseFloat(line.fontSize) > parseFloat(rest.fontSize),
          serif: line.fontFamily !== rest.fontFamily,
        };
      }),
    );
    expect(opening).toEqual({ larger: true, serif: true });
    expect(second).toEqual({ larger: false, serif: false });
  }
});
