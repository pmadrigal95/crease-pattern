import { expect, test } from 'vitest';
import { spriteSvg } from '../../src/lib/origami/sprite';

const svg = spriteSvg();

// Safari ignores a <style> inside the file an external <use> points into: every figure came out
// black, by day and by night. Each shape carries its colour in its own style attribute instead.
test('the figures file has no stylesheet: Safari would ignore it', () => {
  expect(svg).not.toMatch(/<style/);
});

test('every shape in the figures file carries its own colour', () => {
  const paths = svg.match(/<path [^>]*>/g) ?? [];
  expect(paths.length).toBeGreaterThan(20);
  for (const p of paths) expect(p).toMatch(/style="[^"]*(fill|stroke):/);
  // The folded figures' facets: the outline on their group, a fill on each.
  const facets = paths.filter((p) => !/o-(sheet|mountain|valley)/.test(p));
  for (const p of facets) expect(p).toMatch(/style="fill:(var\(|color-mix\(|#)/);
});
