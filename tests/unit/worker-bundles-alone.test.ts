import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';
import { expect, test } from 'vitest';

// The deploy job (deploy.yml) bundles the Worker from what the build uploads: dist,
// wrangler.jsonc and worker/. An import that reaches outside worker/ works on a laptop and in CI,
// which have the whole repository, and fails only in the deploy. This catches it first.

const WORKER = 'worker';

const sources = readdirSync(WORKER, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts'))
  .map((file) => join(WORKER, file));

const relativeImports = (source: string) =>
  [...source.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+['"](\.[^'"]+)['"]/gm)].map((m) => m[1]!);

test.each(sources)('%s imports nothing from outside worker/', (file) => {
  const outside = relativeImports(readFileSync(file, 'utf8')).filter(
    (spec) => !normalize(join(dirname(file), spec)).startsWith(WORKER + sep),
  );
  expect(outside).toEqual([]);
});
