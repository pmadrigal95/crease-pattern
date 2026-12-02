import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { mixOklab } from '../../scripts/oklab';

// The build mixes the origami papers itself (Safari can't mix a mix inside /origami.svg). The
// expected values are Chrome's own color-mix(in oklab, …) for the same colors, read pixel by pixel.
test('mixes in OKLab as the browser does', () => {
  expect(mixOklab('#000000', '#ffffff', 0.5)).toBe('#636363');
  expect(mixOklab('#ECEBE6', '#1B1C1C', 0.9)).toBe('#d4d4cf');
  expect(mixOklab('#E8EEF0', '#171C1F', 0.9)).toBe('#d0d6d8');
  expect(mixOklab('#121313', '#6CC3CF', 0.55)).toBe('#3a5b60');
  expect(mixOklab('#1E6F7D', '#FBFBF9', 0.26)).toBe('#c3d5d8');
});

// No color-mix() may reach the figures' file through the papers: each is a plain color.
test('the origami papers reach /origami.svg as plain colors', () => {
  const origami = readFileSync('src/styles/origami.css', 'utf8');
  const fold = readFileSync('src/components/precrease/FoldToFigure.astro', 'utf8');
  for (const css of [origami, fold])
    for (const [, value] of css.matchAll(/--origami-(?:paper|dark):\s*([^;]+);/g))
      expect(value).not.toMatch(/color-mix/);
});
