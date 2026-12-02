import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { afterAll, describe, expect, test } from 'vitest';
import { measureBundles } from '../../scripts/bundle-sizes.ts';

/** A tiny build: one page, its script, the Inspector it opens, and the Work star with its scene. */
const chunks: Record<string, string> = {
  'masthead.a1.js': 'import("./mount.b2.js");import("./work-model.c3.js");',
  'mount.b2.js': 'import"./shared.f6.js";export const open=1;',
  'shared.f6.js': 'export const helper=2;',
  'work-model.c3.js': 'import"./shared.f6.js";import("./work3d.d4.js");export const star=3;',
  'work3d.d4.js': 'import"./three.e5.js";export const scene=4;',
  'three.e5.js': 'export const three="'.concat('x'.repeat(400), '";'),
};
const dist = mkdtempSync(join(tmpdir(), 'budgets-'));
mkdirSync(join(dist, '_astro'));
for (const [file, code] of Object.entries(chunks)) writeFileSync(join(dist, '_astro', file), code);
writeFileSync(join(dist, 'index.html'), '<script type="module" src="/_astro/masthead.a1.js"></script>');
afterAll(() => rmSync(dist, { recursive: true, force: true }));

const size = (...files: string[]) =>
  files.reduce((sum, f) => sum + brotliCompressSync(Buffer.from(chunks[f] ?? '')).length, 0);

describe('the JavaScript budgets (scripts/bundle-sizes.ts)', () => {
  const measured = measureBundles(dist);

  test('the page counts the scripts its HTML references', () => {
    expect(measured.page).toBe(size('masthead.a1.js'));
  });

  test('on demand counts what they import, stopping at code with a budget of its own', () => {
    expect(measured.onDemand).toBe(size('mount.b2.js', 'shared.f6.js'));
  });

  test('a chunk shared with an earlier group counts there once, and groups stop at the scenes', () => {
    expect(measured.workModel).toBe(size('work-model.c3.js'));
  });

  test('the scenes count themselves and what only they import', () => {
    expect(measured.scene3d).toBe(size('work3d.d4.js', 'three.e5.js'));
  });

  test('a group with nothing built measures zero', () => {
    expect(measured.commandMenu).toBe(0);
  });
});
