import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const svg = readFileSync('public/favicon.svg', 'utf8');
const [base = ''] = svg.split('@media');

// The icon is the site's name: a sheet creased for the waterbomb base, mountain folds solid and
// valley folds dashed (as src/components/precrease/PrecreaseMark.astro draws it).
test('the favicon is a crease pattern: a sheet, its mountain folds and its valley folds', () => {
  expect(svg).toMatch(/<rect class="sheet"/);
  expect(svg).toMatch(/<path class="mountain"/);
  expect(svg).toMatch(/<path class="valley"[^>]*stroke-dasharray/);
});

// Safari draws an SVG favicon without the page's color scheme: the light colors, even on a dark
// toolbar. So the sheet is light outside the media query, and the folds dark on it.
test('the favicon carries its own light sheet, whatever the toolbar', () => {
  expect(base).toMatch(/\.sheet \{ fill: #f[0-9a-f]{5};/);
  expect(base).toMatch(/\.mountain \{ stroke: #[0-3][0-9a-f]{5}; \}/);
});
