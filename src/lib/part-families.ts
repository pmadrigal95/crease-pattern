/**
 * The parts the Inspector can open, by family, for "This site, measured" (WorkReadout.astro). A
 * family is the folder under src/components, or `pages` for what src/pages holds.
 *
 * Some families belong to one essay: their parts only appear on that post's page. Posts come out
 * over time, so a family is counted once its post is in the build, and the home page never names
 * the parts of an essay a visitor can't read yet. The daily deploy rebuilds the site when a post is
 * due (scripts/due-today.ts), and the count follows on its own.
 */
export const FAMILY_ORDER = [
  'pages',
  'site',
  'precrease',
  'sonobe',
  'threads',
  'folds',
  'work',
  'colophon',
  'privacy',
] as const;
export type Family = (typeof FAMILY_ORDER)[number];

/** The families that live in one essay, by the slug of its original. */
export const ESSAY_FAMILIES: Partial<Record<Family, string>> = {
  sonobe: 'one-unit-thirty-shapes',
  threads: 'when-threads-pay-off',
  folds: 'the-button-that-wasnt',
};

/**
 * Each counted family with its parts, the largest first. `parts` maps a part to its file (the
 * Inspector manifest); `posts` holds the slugs of the originals this build includes.
 */
export const partFamilies = (
  parts: Record<string, string>,
  posts: ReadonlySet<string>,
): [Family, string[]][] => {
  const families = new Map<Family, string[]>(FAMILY_ORDER.map((f) => [f, []]));
  for (const [part, file] of Object.entries(parts)) {
    const family = (file.startsWith('src/components/') ? file.split('/')[2] : 'pages') as Family;
    families.get(family)?.push(part);
  }
  return [...families]
    .filter(([family, list]) => {
      const post = ESSAY_FAMILIES[family];
      return list.length > 0 && (post === undefined || posts.has(post));
    })
    .sort((a, b) => b[1].length - a[1].length);
};
