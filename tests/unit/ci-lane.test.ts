import { describe, expect, it } from 'vitest';
import { isContentOnly } from '../../scripts/ci-lane';

const files: Record<string, string> = {
  'src/content/precrease/new-post.mdx': '---\ntitle: New\n---\nWords only.',
  'src/content/precrease/es/nuevo.md': '---\ntitle: Nuevo\n---\nSolo palabras.',
  'src/content/precrease/essay.mdx':
    "---\ntitle: Essay\n---\nimport Demo from '../../components/Demo.astro';",
};
const read = (f: string) => files[f] ?? null;

describe('isContentOnly', () => {
  it('takes the content lane for posts that only change words, in any language', () => {
    expect(
      isContentOnly(['src/content/precrease/new-post.mdx', 'src/content/precrease/es/nuevo.md'], read),
    ).toBe(true);
  });

  it('counts a deleted post as words', () => {
    expect(isContentOnly(['src/content/precrease/gone.mdx'], read)).toBe(true);
  });

  it('takes the full lane for an essay that imports components', () => {
    expect(isContentOnly(['src/content/precrease/essay.mdx'], read)).toBe(false);
  });

  it('takes the full lane as soon as anything else changes, or nothing does', () => {
    expect(isContentOnly(['src/content/precrease/new-post.mdx', 'src/lib/precrease.ts'], read)).toBe(false);
    expect(isContentOnly(['src/content/cases/en/buo.mdx'], read)).toBe(false);
    expect(isContentOnly([], read)).toBe(false);
  });
});
