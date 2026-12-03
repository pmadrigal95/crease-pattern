import { chromium, expect, test, type Page } from '@playwright/test';
import { themes } from '../../src/config/quality';
import { allVisualDirections } from '../../src/config/visual-direction';
import { rememberChoice } from '../support/identity';

// The origami figures in WebKit, the engine of Safari (the webkit project, playwright.config.ts).
// They're drawn from one external sprite (/origami.svg, src/lib/origami/sprite.ts) through <use>,
// and Safari resolves colours there its own way: a nested color-mix() came out black (#169). Each
// figure, in every identity and theme, is drawn in WebKit and in Chromium and must come out the
// same colours, so a token change that Safari reads differently fails here first. It already has:
// tokens written as light-dark() drew the paper dark in WebKit on a dark system with no theme
// chosen (2026-12-03), so tokens.css keeps its selector pair.

const figure = '[data-hero-fold] .stage svg.origami';

/** The hero's figure, as WebKit or Chromium draws it for this identity and theme. */
const shoot = async (page: Page, direction: string, theme: string) => {
  // "system": no choice, on a system set to dark, where the tokens follow color-scheme alone.
  await rememberChoice(page, theme === 'system' ? { direction } : { direction, theme });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme === 'system' ? 'dark' : 'light' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-direction', direction);
  // The identity's surface behind the figure turns on once the browser is idle: wait for it in both.
  await expect(page.locator('html')).toHaveAttribute('data-surface', /.*/, { timeout: 10_000 });
  return page.locator(figure).screenshot({ animations: 'disabled' });
};

/** The figure's average colour, and how much of it is near black, read on a canvas in `page`. */
const colours = (page: Page, png: Buffer) =>
  page.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), {
        width: image.width,
        height: image.height,
      });
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, image.width, image.height).data;
      let [r, g, b, dark] = [0, 0, 0, 0];
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i]!;
        g += data[i + 1]!;
        b += data[i + 2]!;
        if (data[i]! + data[i + 1]! + data[i + 2]! < 60) dark++;
      }
      return { r: r / pixels, g: g / pixels, b: b / pixels, dark: dark / pixels };
    },
    `data:image/png;base64,${png.toString('base64')}`,
  );

for (const direction of allVisualDirections)
  for (const theme of [...themes, 'system'])
    test(`the figure has the same colours in WebKit and Chromium · ${direction} · ${theme}`, async ({
      page,
    }) => {
      const browser = await chromium.launch();
      try {
        const { baseURL, storageState } = test.info().project.use;
        const reference = await browser.newPage({
          ...(baseURL ? { baseURL } : {}),
          ...(storageState ? { storageState } : {}),
        });
        const [webkit, blink] = [
          await shoot(page, direction, theme),
          await shoot(reference, direction, theme),
        ];
        const [w, c] = [await colours(page, webkit), await colours(page, blink)];
        // Engines antialias differently: the average may move a little, never toward black.
        for (const channel of ['r', 'g', 'b'] as const)
          expect(Math.abs(w[channel] - c[channel]), channel).toBeLessThan(12);
        expect(w.dark - c.dark, 'near-black share').toBeLessThan(0.02);
      } finally {
        await browser.close();
      }
    });
