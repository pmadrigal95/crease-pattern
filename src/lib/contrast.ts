/**
 * WCAG 2.2 contrast, in one place: the Inspector measures it on the page
 * (src/components/inspector/measure.ts) and tests/unit/tokens.test.ts holds every identity's palette
 * to it. Pure.
 */

/** An sRGB color, each channel 0 to 255. */
export type Rgb = readonly [number, number, number];

/** WCAG's linearization of one channel, 0 to 255. */
const linear = (c: number) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance: 0 for black, 1 for white. */
export const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** Contrast ratio between two colors, 1 to 21, in either order. */
export const contrastRatio = (a: Rgb, b: Rgb): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** WCAG's large text: 24 px, or 18.66 px (14 pt) bold. Large text needs 3:1 instead of 4.5:1. */
export const isLargeText = (sizePx: number, weight: number): boolean =>
  sizePx >= 24 || (sizePx >= 18.66 && weight >= 700);

/** The ratio text of that size and weight needs to pass AA. */
export const requiredRatio = (large: boolean): number => (large ? 3 : 4.5);

/** `#rrggbb` → its channels. */
export const fromHex = (hex: string): Rgb => {
  const channel = (at: number) => parseInt(hex.slice(at, at + 2), 16);
  return [channel(1), channel(3), channel(5)];
};

/** The channels and alpha of a computed `rgb()` / `rgba()` color; alpha 1 when it has none. */
export const fromComputed = (color: string): { rgb: Rgb; alpha: number } => {
  const [r = 0, g = 0, b = 0, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return { rgb: [r, g, b], alpha };
};
