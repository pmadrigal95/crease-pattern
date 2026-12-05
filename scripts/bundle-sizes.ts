// Measures the JavaScript a visitor receives, the way Cloudflare serves it (Brotli). Shared by the
// budget check (scripts/check-bundle-budgets.ts) and the home page's measured figures
// (scripts/stamp-site-metrics.ts), so the number shown is the number enforced.
//  - page: every script an HTML page references directly.
//  - onDemand: what those scripts can import later, found by following their imports. Files
//    nothing references never reach a visitor and don't count.
//  - workModel: the Work section's Sonobe animator (src/components/site/work-model.ts), loaded on
//    the home page as the section approaches.
//  - scene3d: the 3D scenes, the hero's fox (src/components/inspector/scene3d.ts), the Work star
//    (src/components/site/work3d.ts) and the changelog's relief (src/components/site/changelog3d.ts),
//    and what only they import (three.js, shared). They load only on capable devices.
//  - commandMenu: the command menu (src/components/site/command-menu.ts), loaded on any page the
//    first time a visitor opens it with Ctrl/Cmd+K or its button.
//  - inspectorViews: the Inspector's folded views (src/components/inspector/fold.ts), loaded the
//    first time a visitor picks Fold or Pattern in the panel.
//  - heroPointer: the hero's pointer effects (src/components/site/pointer-*.ts) and their loader
//    (src/scripts/hero-pointer.ts), fetched on the home page at the first real move of a mouse over
//    the hero: the surface and the ink, both counted.
//  - walkthrough: the walkthrough and the first-visit tip (src/components/site/walkthrough.ts,
//    first-tip.ts) and the coach mark they share, loaded when a visitor starts or resumes the
//    walkthrough, or once after their first interaction for the tip.
//  These have budgets of their own, and the other groups stop at them.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { LANGS, commandIndexPath } from '../src/i18n/config.ts';

export const toKb = (bytes: number): number => Math.round((bytes / 1024) * 10) / 10;

/**
 * Code with a budget of its own (src/config/quality.ts), in the order it is counted: its entry
 * chunks, as Vite names them after their source files, and the groups counted before it, whose
 * chunks it doesn't count again. Every group but the scenes stops at the scenes' chunks: they load
 * only on capable devices. A new lazily loaded feature is one row here and one budget.
 */
/** The 3D scenes' entries: every other group stops at them. */
const SCENE_ENTRIES = /^(scene3d|work3d|changelog3d|hero3d|scene3d-support|paper3d)\./;

const OWN_BUDGETS = [
  { group: 'workModel', entries: /^work-model\./, after: [] },
  /**
   * The 3D scenes, and their loader (src/scripts/hero3d.ts) with the device check it runs first
   * (src/lib/scene3d-support.ts). The hero and the Inspector both call the loader to bring the
   * figure up; it is 3D code either way, so it counts here, not in the Inspector's onDemand (where
   * it took 0.8 KB until 2026-11-20).
   */
  { group: 'scene3d', entries: SCENE_ENTRIES, after: ['workModel'] },
  { group: 'commandMenu', entries: /^command-menu\./, after: [] },
  /** The Inspector's folded views. */
  { group: 'inspectorViews', entries: /^fold\./, after: [] },
  /** The hero's pointer effects and what they share. */
  { group: 'heroPointer', entries: /^(hero-pointer|pointer-(layer|surface|ink))\./, after: [] },
  { group: 'walkthrough', entries: /^(walkthrough|walkthrough-strings|coachmark|first-tip)\./, after: [] },
  /** The home page's first-visit scene (PaperScene.astro), loaded only when it will show. */
  { group: 'paperScene', entries: /^paper-scene\./, after: ['walkthrough'] },
] as const satisfies readonly { group: string; entries: RegExp; after: readonly string[] }[];

type OwnGroup = (typeof OWN_BUDGETS)[number]['group'];

/** Whether a chunk is the entry of code with a budget of its own: the page and on-demand groups stop there. */
const isOwnBudget = (file: string): boolean => OWN_BUDGETS.some((b) => b.entries.test(file));

/** Reading Vite's output folder: chunks, their text, their Brotli size, and the imports between them. */
const assetsOf = (dist: string) => {
  const dir = join(dist, '_astro');
  const read = (file: string): string => readFileSync(join(dir, file), 'utf8');
  return {
    dir,
    scripts: readdirSync(dir).filter((f) => f.endsWith('.js')),
    read,
    size: (file: string): number => brotliCompressSync(readFileSync(join(dir, file))).length,
    // Static (`from"./x.js"`, `import"./x.js"`) and dynamic (`import("./x.js")`) imports between chunks.
    importsOf: (file: string): string[] =>
      [...read(file).matchAll(/(?:from|import)\s*\(?\s*["'`]\.\/([^"'`]+\.js)["'`]/g)].map((m) => m[1] ?? ''),
  };
};

/** Bytes, Brotli, per group. */
export const measureBundles = (dist: string): Record<'page' | 'onDemand' | OwnGroup, number> => {
  const { scripts, size, importsOf } = assetsOf(dist);
  const html = readdirSync(dist)
    .filter((f) => f.endsWith('.html'))
    .map((f) => readFileSync(join(dist, f), 'utf8'))
    .join('\n');

  /** Every chunk reachable from `start`, minus `skip` and anything `stop` matches. */
  const closure = (start: string[], skip: Set<string>, stop: (file: string) => boolean = () => false) => {
    const seen = new Set<string>();
    const queue = [...start];
    while (queue.length) {
      const file = queue.pop() ?? '';
      if (seen.has(file) || skip.has(file) || stop(file) || !scripts.includes(file)) continue;
      seen.add(file);
      queue.push(...importsOf(file));
    }
    return seen;
  };
  const sum = (files: Iterable<string>): number => [...files].reduce((total, f) => total + size(f), 0);

  const page = new Set(scripts.filter((f) => html.includes(`/_astro/${f}`)));
  const onDemand = closure([...page].flatMap(importsOf), page, isOwnBudget);
  const counted = new Map<string, Set<string>>([
    ['page', page],
    ['onDemand', onDemand],
  ]);
  // A chunk shared with an earlier group (Vite's helpers, the capability check) counts there once.
  for (const { group, entries, after } of OWN_BUDGETS) {
    const skip = new Set([...page, ...onDemand, ...after.flatMap((g) => [...(counted.get(g) ?? [])])]);
    const stop = group === 'scene3d' ? undefined : (file: string) => SCENE_ENTRIES.test(file);
    counted.set(
      group,
      closure(
        scripts.filter((f) => entries.test(f)),
        skip,
        stop,
      ),
    );
  }
  return Object.fromEntries([...counted].map(([group, files]) => [group, sum(files)])) as Record<
    'page' | 'onDemand' | OwnGroup,
    number
  >;
};

/**
 * Everything one page runs on load: the external scripts it references plus the scripts Astro
 * inlined into it (small ones with no imports), each Brotli-compressed. This is what the home
 * page's "JavaScript on first load" figure reports.
 */
export const measurePage = (dist: string, page: string): number => {
  const html = readFileSync(join(dist, page), 'utf8');
  const external = [...html.matchAll(/<script[^>]*\ssrc="\/_astro\/([^"]+\.js)"/g)].map((m) =>
    readFileSync(join(dist, '_astro', m[1] ?? '')),
  );
  const inline = [
    ...html.matchAll(
      /<script(?![^>]*\ssrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g,
    ),
  ]
    .map((m) => m[1] ?? '')
    .filter((code) => code.trim());
  return [...external, ...inline].reduce((sum, code) => sum + brotliCompressSync(code).length, 0);
};

/** Every file in Vite's output folder whose name matches `pattern`, Brotli. Zero when there is none. */
const measureAssets = (dist: string, pattern: RegExp): number => {
  const { dir } = assetsOf(dist);
  return readdirSync(dir)
    .filter((f) => pattern.test(f))
    .reduce((sum, f) => sum + brotliCompressSync(readFileSync(join(dir, f))).length, 0);
};

/** The Inspector's manifest as Vite emits it (/_astro/inspector.<hash>.json), fetched when the panel opens. */
export const measureInspectorData = (dist: string): number =>
  measureAssets(dist, /^inspector\.[\w-]+\.json$/);

/** The Inspector's styles (/_astro/inspector.<hash>.css), fetched when the panel opens, like its manifest. */
export const measureInspectorStyles = (dist: string): number =>
  measureAssets(dist, /^inspector\.[\w-]+\.css$/);

/** The coach marks' styles (src/components/site/coachmark.css), fetched with the first one. */
export const measureCoachmarkStyles = (dist: string): number =>
  measureAssets(dist, /^coachmark\.[\w-]+\.css$/);

/**
 * The command menu's index (/commands.json, /es/commands.json…: scripts/build-command-index.ts),
 * Brotli: fetched the first time the menu opens. A page loads only its language's, so the budget
 * holds the largest.
 */
export const measureCommandData = (dist: string): number =>
  Math.max(
    ...LANGS.map((lang) => brotliCompressSync(readFileSync(join(dist, commandIndexPath(lang)))).length),
  );

/**
 * The 3D scenes' data files as Vite emits them (/_astro/*.<hash>.bin, such as the Irazú's height
 * grid). They download with the scene, on the home page only.
 */
export const measureSceneData = (dist: string): number => measureAssets(dist, /\.bin$/);

/**
 * Pablo's 2022 solver (public/wasm/solver-2022, M7), Brotli: each build is a module and its
 * generated glue, and a reader downloads one of them per run, so the budget holds the larger.
 */
export const measureSolver2022 = (dist: string): number => {
  const dir = join(dist, 'wasm', 'solver-2022');
  const build = (name: string) =>
    [`${name}.mjs`, `${name}.wasm`].reduce(
      (sum, f) => sum + brotliCompressSync(readFileSync(join(dir, f))).length,
      0,
    );
  return Math.max(build('serial'), build('pthreads'));
};

/**
 * Everything one Precrease post can run: the scripts its page references, what they import, and
 * the Web Workers they start, with the workers' own imports. Workers count because a reader who
 * presses Run downloads them. Pages missing from `dist` (drafts in a production build) are
 * skipped, so a production build measures only the posts that are out.
 */
export const measurePosts = (dist: string, paths: string[]): { path: string; bytes: number }[] => {
  const assets = assetsOf(dist);
  const { read, size } = assets;
  const scripts = new Set(assets.scripts);
  const linksOf = (file: string): string[] => [
    ...assets.importsOf(file),
    ...[...read(file).matchAll(/new URL\(\s*["'`]\/_astro\/([^"'`]+\.js)["'`]/g)].map((m) => m[1] ?? ''),
  ];
  return paths.flatMap((path) => {
    let html: string;
    try {
      html = readFileSync(join(dist, `${path}.html`), 'utf8');
    } catch {
      return [];
    }
    const seen = new Set<string>();
    const queue = [...html.matchAll(/\/_astro\/([^"'\s]+\.js)/g)].map((m) => m[1] ?? '');
    while (queue.length) {
      const file = queue.pop() ?? '';
      // The 3D scenes and the Work animator load only on the home page, never on a post.
      if (seen.has(file) || !scripts.has(file) || isOwnBudget(file)) continue;
      seen.add(file);
      queue.push(...linksOf(file));
    }
    return [{ path, bytes: [...seen].reduce((sum, f) => sum + size(f), 0) }];
  });
};
