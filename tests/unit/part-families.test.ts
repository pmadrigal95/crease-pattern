import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ESSAY_FAMILIES, partFamilies } from '../../src/lib/part-families';

const parts = {
  'index#hero': 'src/pages/[...locale]/index.astro',
  Header: 'src/components/site/Header.astro',
  Footer: 'src/components/site/Footer.astro',
  UnitFold: 'src/components/sonobe/UnitFold.astro',
  AmdahlDemo: 'src/components/threads/AmdahlDemo.astro',
  GranularityDemo: 'src/components/threads/GranularityDemo.astro',
};

describe('part families', () => {
  test('an essay family is counted only once its post is in the build', () => {
    const before = partFamilies(parts, new Set(['the-work-before-the-shape']));
    expect(before.map(([family]) => family)).toEqual(['site', 'pages']);

    const after = partFamilies(parts, new Set(['the-work-before-the-shape', 'when-threads-pay-off']));
    expect(after).toEqual([
      ['site', ['Header', 'Footer']],
      ['threads', ['AmdahlDemo', 'GranularityDemo']],
      ['pages', ['index#hero']],
    ]);
  });

  test('every essay family names a post that exists', () => {
    for (const slug of Object.values(ESSAY_FAMILIES))
      expect(existsSync(`src/content/precrease/${slug}.mdx`), slug).toBe(true);
  });
});
