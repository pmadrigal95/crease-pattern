import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { LocalKey, SessionKey } from '../../src/config/storage';
import { LANGS } from '../../src/i18n/config';

const read = (path: string) => readFileSync(path, 'utf8');
const registered: string[] = [...Object.values(LocalKey), ...Object.values(SessionKey)];

/** Every quoted `pm.*` string in src's code, with where it is. Comments name keys in backticks. */
const used = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(ts|astro|vue)$/.test(f) && !f.endsWith('storage.ts'))
  .flatMap((f) =>
    [...read(join('src', f)).matchAll(/['"](pm\.[a-zA-Z.]+)['"]/g)].map((m) => ({ key: m[1] ?? '', at: f })),
  );

/**
 * Keys /privacy doesn't name yet, each with its reason. Empty is the goal: a key the visitor can
 * find in their browser and not on /privacy breaks the page's promise.
 */
const UNLISTED: Record<string, string> = {
  [SessionKey.RevealCard]:
    'session-only position of the card a page opened from; its /privacy sentence is pending the author',
};

describe('browser storage keys (src/config/storage.ts)', () => {
  test('every key the code writes is registered', () => {
    const unknown = used.filter(({ key }) => !registered.includes(key)).map(({ key, at }) => `${at}: ${key}`);
    expect(unknown, 'Register the key in src/config/storage.ts').toEqual([]);
  });

  test('every registered key is used', () => {
    const unused = registered.filter((key) => !used.some((u) => u.key === key));
    expect(unused, 'Remove the key from src/config/storage.ts').toEqual([]);
  });

  test.each(LANGS)('/privacy (%s) names every key', (lang) => {
    const page = read(`src/content/pages/${lang}/privacy.mdx`);
    const missing = registered.filter((key) => !(key in UNLISTED) && !page.includes(`\`${key}\``));
    expect(missing, 'Name the key on /privacy, or add it to UNLISTED with a reason').toEqual([]);
  });
});
