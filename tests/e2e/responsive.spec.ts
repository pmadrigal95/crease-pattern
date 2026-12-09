import { expect, test, type Page } from '@playwright/test';

// Layout fixes from the M8 responsive review (portfolio-discovery/44-responsive.md): each test
// holds one place that used to widen, clip or overlap at a real device size.

/** How far the page reaches past the window (the body clips it, so this is content lost). */
const spill = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the masthead keeps the full window while the Inspector is open', async ({ page }) => {
  for (const width of [768, 812, 1024, 1180]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/es');
    await page.locator('.mast .inspect').click();
    await expect(page.locator('#pm-inspector')).toBeVisible();
    const row = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
      const nav = document.querySelector('.mast nav');
      const me = box('.mast .me');
      const acts = box('.mast .acts');
      const menu = box('.mast nav');
      if (!nav || !me || !acts || !menu) throw new Error('No masthead');
      return {
        mast: box('.mast')?.width ?? 0,
        menuHidden: nav.scrollWidth - nav.clientWidth,
        // Each part ends before the next begins: no word sits on another.
        meToMenu: menu.left - me.right,
        menuToActs: acts.left - menu.right,
      };
    });
    expect(row.mast, `masthead width at ${width}px`).toBe(width);
    expect(row.menuHidden, `menu cut off at ${width}px`).toBe(0);
    expect(row.meToMenu, `name over the menu at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(row.menuToActs, `menu over the actions at ${width}px`).toBeGreaterThanOrEqual(0);
  }
});

test('a post table scrolls in its own frame on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/es/precrease/cuando-los-hilos-valen-la-pena', '/precrease/when-threads-pay-off']) {
    await page.goto(path);
    expect(await spill(page), path).toBeLessThanOrEqual(0);
    const frame = page.locator('.prose .table-scroll').first();
    await expect(frame).toHaveAttribute('role', 'region');
    await expect(frame).toHaveAttribute('tabindex', '0');
    await expect(frame).toHaveAccessibleName(/.+/);
    // The last column is reachable: scrolled to the end, the frame shows the table's right edge.
    const end = await frame.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      const table = el.querySelector('table')?.getBoundingClientRect();
      return { table: table?.right ?? Infinity, frame: el.getBoundingClientRect().right };
    });
    expect(end.table).toBeLessThanOrEqual(end.frame + 1);
  }
  // On a wide screen the table fits, so the frame is no tab stop.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('.prose .table-scroll').first()).not.toHaveAttribute('tabindex', '0');
});

test('topic map counts stay on screen in Spanish at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/es/precrease/map');
  expect(await spill(page)).toBeLessThanOrEqual(0);
  const widest = await page.evaluate(() =>
    Math.max(...[...document.querySelectorAll('.tree .count')].map((c) => c.getBoundingClientRect().right)),
  );
  expect(widest).toBeLessThanOrEqual(320);
});

test('the contact postcard never widens a tablet or a landscape phone', async ({ page }) => {
  const sizes: [number, number][] = [
    [768, 1024],
    [812, 375],
    [900, 700],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    // Before it lands (still turned) and after.
    expect(await spill(page), `before it lands at ${width}px`).toBeLessThanOrEqual(0);
    await page.locator('.postcard').scrollIntoViewIfNeeded();
    await expect(page.locator('.postcard')).toHaveClass(/arrived/);
    expect(await spill(page), `landed at ${width}px`).toBeLessThanOrEqual(0);
  }
});

test('on a phone the sections take their own row, each with room around its word', async ({ page }) => {
  for (const width of [320, 375, 430]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/es/work');
    const row = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
      const me = box('.mast .me');
      const menu = box('.mast nav');
      const links = [...document.querySelectorAll('.mast nav a')].map((a) => {
        const range = document.createRange();
        range.selectNodeContents(a.firstChild ?? a);
        return { box: a.getBoundingClientRect(), word: range.getBoundingClientRect().width };
      });
      if (!me || !menu) throw new Error('No masthead');
      return {
        below: menu.top >= me.bottom,
        shortest: Math.min(...links.map((l) => l.box.height)),
        tightest: Math.min(...links.map((l) => l.box.width - l.word)),
      };
    });
    expect(row.below, `menu under the name at ${width}px`).toBe(true);
    expect(row.shortest, `link height at ${width}px`).toBeGreaterThanOrEqual(40);
    expect(row.tightest, `room around each word at ${width}px`).toBeGreaterThanOrEqual(4);
  }
});

test('the command menu takes the height there is on a phone on its side', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto('/');
  await page.locator('.mast .commands').click();
  const menu = page.locator('dialog.cmdk[open]');
  await expect(menu).toBeVisible();
  const height = await menu.evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThan(300);
});

test.describe('a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('reads touch instructions and no key hints', async ({ page }) => {
    expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
    await page.goto('/es');
    await page.locator('.mast .inspect').click();
    await expect(page.locator('#pm-inspector .intro-touch')).toBeVisible();
    await expect(page.locator('#pm-inspector .intro-pointer')).toBeHidden();
    await page.locator('#pm-inspector .close').click();

    await page.locator('.mast .commands').click();
    await expect(page.locator('dialog.cmdk[open] .cmdk-option').first()).toBeVisible();
    await expect(page.locator('.cmdk-keys')).toHaveCount(1);
    await expect(page.locator('.cmdk-keys')).toBeHidden();
    await expect(page.locator('.cmdk-hint')).toBeHidden();
    await page.keyboard.press('Escape');

    await page.goto('/es/precrease');
    await expect(
      page.locator('.precrease-search kbd, [data-inspect="PrecreaseSearch"] kbd').first(),
    ).toBeHidden();
  });
});

test('privacy host names break inside a 320 px column', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/privacy', '/es/privacy']) {
    await page.goto(path);
    expect(await spill(page), path).toBeLessThanOrEqual(0);
  }
});

test('Precrease targets are at least 24 px tall', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/es/precrease/map');
  const heights = await page.evaluate(() =>
    [...document.querySelectorAll('.tree summary, .precrease-mast nav a')].map(
      (el) => el.getBoundingClientRect().height,
    ),
  );
  expect(heights.length).toBeGreaterThan(3);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(24);
});

test('margin notes sit in the margin from 1200 px', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/precrease/one-unit-thirty-shapes');
  const place = await page.evaluate(() => {
    const note = document.querySelector('.margin-note .note')?.getBoundingClientRect();
    const body = document.querySelector('.reading > .body')?.getBoundingClientRect();
    if (!note || !body) throw new Error('No note');
    return { gap: note.left - body.right, right: note.right };
  });
  expect(place.gap).toBeGreaterThan(0);
  expect(place.right).toBeLessThanOrEqual(1200);
});

test('the command menu asks briefly on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/es');
  await page.locator('.mast .commands').click();
  const input = page.locator('dialog.cmdk[open] input');
  await expect(input).toHaveAttribute('placeholder', 'Busca o escribe un comando');
  const fits = await input.evaluate((el: HTMLInputElement) => {
    const probe = document.createElement('span');
    probe.textContent = el.placeholder;
    probe.style.font = getComputedStyle(el).font;
    probe.style.position = 'absolute';
    document.body.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width <= el.clientWidth;
  });
  expect(fits).toBe(true);
});

/** Each target outside a sentence under 24 × 24 px, as "TAG \"text\" WxH" (runs in the page). */
const smallTargets = () => {
  const sentence = /^(P|LI|DD|BLOCKQUOTE|FIGCAPTION|SPAN|EM|SMALL)$/;
  // A checkbox is pressed through its label (a margin note's number, say).
  const targetOf = (el: HTMLElement): HTMLElement =>
    (el instanceof HTMLInputElement && /^(checkbox|radio)$/.test(el.type) ? el.labels?.[0] : null) ?? el;
  const exempt = (el: HTMLElement, target: HTMLElement) => {
    const style = getComputedStyle(target);
    if (style.visibility === 'hidden' || el.closest('[hidden], [inert]')) return true;
    return style.display === 'inline' && sentence.test(target.parentElement?.tagName ?? '');
  };
  // An SVG link's target is its hit area, measured from the painted shapes.
  const boxOf = (el: HTMLElement, target: HTMLElement) =>
    (el.closest('svg') ? el.querySelector('.hit') : target)?.getBoundingClientRect();
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(
    'main a[href], main button, main input, main select, main summary',
  )) {
    const target = targetOf(el);
    const box = exempt(el, target) ? undefined : boxOf(el, target);
    if (box?.width && box.height && (box.width < 24 || box.height < 24))
      out.push(
        `${el.tagName} "${el.textContent?.trim().slice(0, 20)}" ${Math.round(box.width)}x${Math.round(box.height)}`,
      );
  }
  return out;
};

// Every target outside a sentence is at least 24 × 24 px (WCAG 2.5.8), on the pages that had the
// smallest ones. A checkbox counts with its label, which is the part a finger presses.
test('targets are at least 24 px on phones', async ({ page }) => {
  const pages = [
    '/colophon',
    '/precrease/one-unit-thirty-shapes',
    '/es/precrease/cuando-los-hilos-valen-la-pena',
    '/precrease/subscribe',
    '/work',
  ];
  for (const [width, height] of [
    [375, 812],
    [812, 375],
  ] as [number, number][]) {
    await page.setViewportSize({ width, height });
    for (const path of pages) {
      await page.goto(path);
      const small = await page.evaluate(smallTargets);
      expect(small, `${path} at ${width}px`).toEqual([]);
    }
  }
});

// The postmark's clock sits inside its inner ring: "5:57 p. m." on one line was wider than it.
test('the postmark time fits inside its ring, in Spanish on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const time of ['2026-12-02T23:57:00Z', '2026-12-02T15:05:00Z']) {
    await page.clock.setFixedTime(new Date(time));
    await page.goto('/es');
    const mark = page.locator('.postmark');
    await expect(mark.locator('[data-clock-time]')).toHaveText(/^\d{1,2}:\d{2}$/);
    await expect(mark.locator('[data-clock-period]')).toHaveText(/m\./);
    const fit = await mark.evaluate((svg) => {
      const ring = svg.querySelectorAll('circle')[1]!.getBoundingClientRect();
      return [...svg.querySelectorAll('tspan')].map((t) => {
        const b = t.getBoundingClientRect();
        return b.left >= ring.left && b.right <= ring.right && b.top >= ring.top && b.bottom <= ring.bottom;
      });
    });
    expect(fit, time).toEqual([true, true]);
  }
});

// One phone boundary: below 720 px is a phone, 720 is wide, for every part of the page at once
// (the Inspector's sheet, the masthead and the changelog map used to disagree at exactly 720).
test('at 720 px every part reads the page as wide, at 719 as a phone', async ({ page }) => {
  for (const [width, phone] of [
    [719, true],
    [720, false],
    [721, false],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const read = await page.evaluate(() => ({
      phone: matchMedia('(width < 720px)').matches,
      wide: matchMedia('(width >= 720px)').matches,
    }));
    expect(read, String(width)).toEqual({ phone, wide: !phone });
  }
});
