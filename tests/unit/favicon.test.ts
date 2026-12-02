import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Safari draws an SVG favicon without the page's color scheme: the light colors, even on a dark
// toolbar. The near-black faces of the fox need their own light sheet, outside the media query.
test('the favicon carries its own light sheet, whatever the toolbar', () => {
  const svg = readFileSync('public/favicon.svg', 'utf8');
  const [base = ''] = svg.split('@media');
  expect(svg).toMatch(/<rect class="sheet"[^>]*width="48"[^>]*height="48"/);
  expect(base).toMatch(/\.sheet \{ fill: #f[0-9a-f]{5}; \}/);
});
