// Builds src/styles/tokens.css and src/generated/tokens.json from the DTCG files in tokens/.
// Primitive color sets live per visual direction (tokens/directions/<id>.json) with a light
// and a dark group; base.json holds identity-independent tokens (type, space, radius, motion).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FALLBACK_DIRECTION } from './tokens-config.ts';
import { mixOklab } from './oklab.ts';
import { SURFACE_FILES } from '../src/config/visual-direction.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** A DTCG group: nested groups and tokens ({ $value }), keys starting with $ are metadata. */
interface TokenGroup {
  [key: string]: TokenGroup | string | number | undefined;
}
type Vars = Record<string, string>;

const read = (p: string): TokenGroup => JSON.parse(readFileSync(join(root, p), 'utf8')) as TokenGroup;
const kebab = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

const flatten = (group: TokenGroup, prefix = ''): Vars => {
  const out: Vars = {};
  for (const [key, node] of Object.entries(group)) {
    if (key.startsWith('$')) continue;
    const name = prefix ? `${prefix}-${kebab(key)}` : kebab(key);
    if (!node || typeof node !== 'object') continue;
    if ('$value' in node) out[name] = String(node.$value);
    else Object.assign(out, flatten(node, name));
  }
  return out;
};

const decl = (vars: Vars, prefix: string): string =>
  Object.entries(vars)
    .map(([k, v]) => `  --${prefix}${k}: ${v};`)
    .join('\n');

/** The origami papers, mixed here rather than with color-mix(): Safari can't mix a mix inside the
 *  figures' external SVG (scripts/oklab.ts). src/styles/origami.css and FoldToFigure read them. */
const papers = (c: Vars): Vars => ({
  'paper-night': mixOklab(c['ink'] ?? '', c['surface'] ?? '', 0.9),
  'fold-shade': mixOklab(c['bg'] ?? '', c['accent-ui'] ?? '', 0.55),
});
const colors = (c: Vars): string => `${decl(c, 'color-')}\n${decl(papers(c), 'origami-')}`;

const base = flatten(read('tokens/base.json'));
const directions = readdirSync(join(root, 'tokens/directions'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => {
    const json = read(`tokens/directions/${f}`);
    return {
      id: basename(f, '.json'),
      light: flatten(json.light as TokenGroup),
      dark: flatten(json.dark as TokenGroup),
    };
  });

const fallback = directions.find((d) => d.id === FALLBACK_DIRECTION);
if (!fallback) throw new Error(`Missing tokens for fallback direction "${FALLBACK_DIRECTION}"`);

// Every identity must define the same color tokens in both themes, each with a value:
// a missing or misspelled token would otherwise fall back silently to another identity's color.
const expected = Object.keys(fallback.light).sort().join();
for (const d of directions) {
  for (const theme of ['light', 'dark'] as const) {
    const keys = Object.keys(d[theme]).sort().join();
    if (keys !== expected)
      throw new Error(
        `tokens/directions/${d.id}.json (${theme}) does not match the token set of "${FALLBACK_DIRECTION}"`,
      );
    for (const [k, v] of Object.entries(d[theme])) {
      if (typeof v !== 'string' || !v.trim())
        throw new Error(`tokens/directions/${d.id}.json (${theme}): "${k}" has no value`);
    }
  }
}

/*
 * Each identity's colours, for the whole page (`data-direction` on the root) and for any one part of
 * it (`data-palette` on an element: "Choose your paper" shows the three papers side by side, each
 * in its own colours, light or dark with the page).
 */
const lightSelector = (id: string) => `:root[data-direction='${id}'],\n[data-palette='${id}']`;
const darkMediaSelector = (id: string) =>
  `  :root[data-direction='${id}']:not([data-theme='light']),\n  :root:not([data-theme='light']) [data-palette='${id}']`;
const darkForcedSelector = (id: string) =>
  `:root[data-direction='${id}'][data-theme='dark'],\n:root[data-theme='dark'] [data-palette='${id}']`;

/*
 * Each identity's surface texture (public/textures), named once per identity, and `--texture` for
 * the one in force: the page's identity, or the one a [data-palette] part wears. Only a rule that
 * paints it downloads it.
 */
const textureOf = (id: string): string => {
  const file = (SURFACE_FILES as Record<string, string | undefined>)[id];
  if (!file) throw new Error(`No surface texture for "${id}" in src/config/visual-direction.ts`);
  return `  --texture-${id}: url('/textures/${file}.svg');`;
};
const textures = directions.map((d) => textureOf(d.id)).join('\n');
const texture = (id: string): string => `  --texture: var(--texture-${id});`;

const lightBlocks = directions
  .map((d) => `${lightSelector(d.id)} {\n${colors(d.light)}\n${texture(d.id)}\n}`)
  .join('\n\n');
const darkMedia = directions
  .map(
    (d) =>
      `${darkMediaSelector(d.id)} {\n${colors(d.dark).replace(/^/gm, '  ')}\n    color-scheme: dark;\n  }`,
  )
  .join('\n\n');
const darkForced = directions
  .map((d) => `${darkForcedSelector(d.id)} {\n${colors(d.dark)}\n  color-scheme: dark;\n}`)
  .join('\n\n');

const css = `/* Generated by scripts/build-tokens.ts. Do not edit: change tokens/*.json instead. */

:root {
${decl(base, '')}
${colors(fallback.light)}
${textures}
${texture(fallback.id)}
  /* Inspector box model, derived from each identity's palette. */
  --color-bm-margin: color-mix(in srgb, var(--color-earth) 34%, transparent);
  --color-bm-border: color-mix(in srgb, var(--color-mute) 45%, transparent);
  --color-bm-padding: color-mix(in srgb, var(--color-second) 30%, transparent);
  --color-bm-content: color-mix(in srgb, var(--color-accent-ui) 26%, transparent);
}

${lightBlocks}

@media (prefers-color-scheme: dark) {
${darkMedia}
}

${darkForced}
`;

const manifest = {
  generatedFrom: 'tokens/',
  base,
  directions: Object.fromEntries(directions.map((d) => [d.id, { light: d.light, dark: d.dark }])),
};

mkdirSync(join(root, 'src/styles'), { recursive: true });
mkdirSync(join(root, 'src/generated'), { recursive: true });
writeFileSync(join(root, 'src/styles/tokens.css'), css);
writeFileSync(join(root, 'src/generated/tokens.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`tokens: ${directions.length} directions, ${Object.keys(base).length} base tokens`);
