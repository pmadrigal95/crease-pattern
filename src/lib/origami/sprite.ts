/**
 * Every origami figure as one SVG file, /origami.svg (src/pages/origami.svg.ts): each figure folded
 * (`origami-<id>`) and laid open as its crease pattern (`origami-<id>-flat`), as symbols the
 * masthead, the footer, the hero and the 404 map place with <use href="/origami.svg#…">.
 *
 * A file, not markup in every page: the browser downloads it once and caches it, and the pages
 * stay as light as before. That mattered: inline, it pushed the About page's HTML past the first
 * round trip of a slow connection (one more round trip, about 75 ms of LCP).
 *
 * The colours are written on the shapes (see FILL: Safari ignores the file's own stylesheet),
 * written with the page's custom properties, which do cross into it: the
 * identity's accent, ink and surface, and --origami-paper and --origami-dark from
 * src/styles/origami.css. Which figure shows is still the page's call (origami.css).
 */
import { createHash } from 'node:crypto';
import { EDGE_MIX, FROG_EYE, ROLE_MIX, VIEWBOX, flatMark, foldedMark, type Role } from './marks';
import { MODEL_IDS, type ModelId } from './models';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const paper = (mix: number) => `color-mix(in oklab, var(--color-accent) ${pct(mix)}, var(--origami-paper))`;

/** Each role's fill. Safari ignores a <style> inside the file an external <use> points into (every
 *  figure came out black), but keeps each shape's own style attribute, custom properties and
 *  color-mix() included: so the colours are written on the shapes. */
const FILL: Record<Role, string> = {
  light: paper(ROLE_MIX.light),
  mid: paper(ROLE_MIX.mid),
  shade: paper(ROLE_MIX.shade),
  deep: paper(ROLE_MIX.deep),
  accent: 'var(--color-accent)',
  wing: 'var(--color-accent-ui)',
  edge: `color-mix(in oklab, var(--color-accent) ${pct(1 - EDGE_MIX)}, var(--origami-dark))`,
};
/** Every facet's outline, on the group (stroke inherits). */
const FACETS = 'stroke:var(--color-surface);stroke-width:0.1;stroke-linejoin:round';
const SHEET = 'fill:var(--color-surface);stroke:var(--color-rule);stroke-width:0.3';
const CREASE = 'fill:none;stroke:var(--color-accent-ui);stroke-width:0.55;stroke-linecap:round';

const fillOf = (id: ModelId, role: Role): string =>
  id === 'frog' && role === 'accent' ? FROG_EYE : FILL[role];

const symbols = (id: ModelId): string => {
  const folded = foldedMark(id)
    .facets.map((f) => `<path class="o-${f.role}" style="fill:${fillOf(id, f.role)}" d="${f.d}"/>`)
    .join('');
  const flat = flatMark(id);
  const open = [
    ...flat.facets.map((d) => `<path class="o-sheet" style="${SHEET}" d="${d}"/>`),
    `<path class="o-mountain" style="${CREASE}" d="${flat.mountain}"/>`,
    `<path class="o-valley" style="${CREASE};stroke-dasharray:1.4 1.2" d="${flat.valley}"/>`,
  ].join('');
  return `<symbol id="origami-${id}" viewBox="${VIEWBOX}"><g style="${FACETS}">${folded}</g></symbol><symbol id="origami-${id}-flat" viewBox="${VIEWBOX}">${open}</symbol>`;
};

/** The whole file. */
export const spriteSvg = (): string =>
  `<svg xmlns="http://www.w3.org/2000/svg">${MODEL_IDS.map(symbols).join('')}</svg>`;

/** A short fingerprint of the file, so a changed figure never comes from an old cache. */
const version = createHash('sha256').update(spriteSvg()).digest('hex').slice(0, 10);

/** Where a figure's symbol is: folded, or laid open as its crease pattern. */
export const spriteHref = (id: ModelId, flat = false): string =>
  `/origami.svg?v=${version}#origami-${id}${flat ? '-flat' : ''}`;
