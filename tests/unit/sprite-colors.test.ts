/**
 * Safari draws a color-mix() black inside an external SVG <use> (/origami.svg) when one of its
 * operands is a custom property that is itself a color-mix() (#169). The sprite's own stylesheet
 * (src/lib/origami/sprite.ts) mixes the page's colours, so every property it mixes must resolve,
 * through any aliases, to a plain colour: a mix the sprite needs is done at build time, in OKLab
 * (scripts/oklab.ts, emitted by scripts/build-tokens.ts).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const sprite = readFileSync('src/lib/origami/sprite.ts', 'utf8');
const styles = readdirSync('src/styles')
  .filter((f) => f.endsWith('.css'))
  .map((f) => join('src/styles', f))
  .filter((f) => existsSync(f))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

/** Every value a custom property is given anywhere in the site's stylesheets. */
const definitions = (name: string): string[] =>
  [...styles.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1]?.trim() ?? '');

/** The properties a value reads. */
const reads = (value: string): string[] => [...value.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1] ?? '');

/** Each property `name` resolves through, with the value that makes it a mix, if any. */
const nestedMixes = (name: string, seen = new Set<string>()): string[] => {
  if (seen.has(name)) return [];
  seen.add(name);
  return definitions(name).flatMap((value) =>
    value.includes('color-mix(')
      ? [`${name}: ${value}`]
      : reads(value).flatMap((next) => nestedMixes(next, seen)),
  );
};

describe("the sprite's colours (src/lib/origami/sprite.ts)", () => {
  const mixed = [...new Set([...sprite.matchAll(/color-mix\(([^;]*);/g)].flatMap((m) => reads(m[1] ?? '')))];

  test('the sprite mixes the page colours it is meant to', () => {
    expect(mixed).toContain('--origami-paper');
  });

  test('no property the sprite mixes is itself a color-mix()', () => {
    expect(
      mixed.flatMap((name) => nestedMixes(name)),
      'Mix it at build time (scripts/oklab.ts) and give the sprite the plain colour',
    ).toEqual([]);
  });
});
