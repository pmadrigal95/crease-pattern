// The paper surfaces (doc 43): seamless raster tiles laid under the site's paper objects (margin
// notes, title blocks, the closing card, tickets, postcards, case cards), one material per
// identity and theme. Washi carries the sheet itself: a cloudy formation, long soft fibres lighter
// than the sheet and a few darker kozo strands. Contour carries the fine grain of a printed map.
// Basalt has none: a stone surface stays smooth.
//
// Each tile is a signed field over a TILE x TILE grid: positive values darken the surface (ink),
// negative ones lighten it (paper white). Night tiles are the same sheet at half the strength or
// less, so the fibres stay the light part of the sheet without reading as scratches.
import { random } from './shared.ts';

export const TILE = 256;

/** A tile as straight RGBA bytes, ready to encode, `size` pixels square. */
export interface PaperTile {
  file: string;
  size: number;
  rgba: Uint8ClampedArray;
}

type Field = Float32Array;
type Rgb = readonly [r: number, g: number, b: number];

const INK: Rgb = [40, 34, 26];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

const at = (x: number, y: number): number => {
  const wrap = (v: number) => ((Math.round(v) % TILE) + TILE) % TILE;
  return wrap(y) * TILE + wrap(x);
};

/** Seamless value noise: `period` cells across the tile, smoothly interpolated. */
const noise = (rand: () => number, period: number): Field => {
  const grid = Float32Array.from({ length: period * period }, rand);
  const cell = (i: number, j: number) =>
    grid[((j + period) % period) * period + ((i + period) % period)] ?? 0;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const out = new Float32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const u = (x / TILE) * period;
      const v = (y / TILE) * period;
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [ease(u - i), ease(v - j)];
      const top = cell(i, j) * (1 - a) + cell(i + 1, j) * a;
      const bottom = cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a;
      out[y * TILE + x] = top * (1 - b) + bottom * b;
    }
  return out;
};

/** One fibre: a long, gently curving stroke that fades at both ends, about 1.5px wide. */
const fibre = (field: Field, rand: () => number, light: boolean, amount: number): void => {
  let [x, y, angle] = [rand() * TILE, rand() * TILE, rand() * Math.PI * 2];
  const length = 70 + rand() * 170;
  const strength = (0.4 + rand() * 0.6) * amount;
  for (let t = 0; t < length; t += 0.5) {
    angle += (rand() - 0.5) * 0.03;
    x += Math.cos(angle) * 0.5;
    y += Math.sin(angle) * 0.5;
    const fade = Math.sin((t / length) * Math.PI) * strength;
    for (const [dx, dy, weight] of [
      [0, 0, 1],
      [1, 0, 0.45],
      [0, 1, 0.45],
    ] as const) {
      const k = at(x + dx, y + dy);
      const v = field[k] ?? 0;
      field[k] = light ? Math.min(v, -fade * weight) : Math.max(v, fade * weight);
    }
  }
};

const washi = (strength: number): Field => {
  const rand = random(0x9a9e7);
  const cloud = noise(rand, 4);
  const mid = noise(rand, 16);
  const field = Float32Array.from(
    cloud,
    (c, k) => ((c - 0.5) * 0.45 + ((mid[k] ?? 0.5) - 0.5) * 0.2) * strength,
  );
  for (let n = 0; n < 38; n++) fibre(field, rand, true, 1.6 * strength);
  for (let n = 0; n < 9; n++) fibre(field, rand, false, 0.9 * strength);
  return field;
};

/** Contour's grain, as a printed map's: a half-size tile (128 px), since grain needs no room. */
export const GRAIN = TILE / 2;
const contour = (strength: number): Field => {
  const rand = random(0xc0a7);
  return Float32Array.from({ length: GRAIN * GRAIN }, () => rand() * 0.55 * strength);
};

/** The field as pixels: positive values in `dark`, negative ones in `light`. */
const pixels = (field: Field, dark: Rgb, light: Rgb): Uint8ClampedArray => {
  const rgba = new Uint8ClampedArray(field.length * 4);
  field.forEach((v, k) => {
    const [r, g, b] = v >= 0 ? dark : light;
    // Alpha in steps of 4 of 255: the eye can't tell at these strengths, and the file is smaller.
    rgba.set([r, g, b, Math.round((Math.min(1, Math.abs(v)) * 255) / 4) * 4], k * 4);
  });
  return rgba;
};

/** Every paper tile the site uses (src/styles/materials.css). */
export const paperTiles = (): PaperTile[] => [
  { file: 'paper-washi-light.webp', size: TILE, rgba: pixels(washi(0.22), INK, WHITE) },
  { file: 'paper-washi-dark.webp', size: TILE, rgba: pixels(washi(0.03), BLACK, WHITE) },
  { file: 'paper-contour-light.webp', size: GRAIN, rgba: pixels(contour(0.1), INK, WHITE) },
  { file: 'paper-contour-dark.webp', size: GRAIN, rgba: pixels(contour(0.05), WHITE, WHITE) },
];
