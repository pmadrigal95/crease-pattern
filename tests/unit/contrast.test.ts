import { describe, expect, test } from 'vitest';
import {
  contrastRatio,
  fromComputed,
  fromHex,
  isLargeText,
  luminance,
  requiredRatio,
} from '../../src/lib/contrast';

describe('WCAG contrast (src/lib/contrast.ts)', () => {
  test('black on white is 21:1, a color on itself 1:1, in either order', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrastRatio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
    expect(contrastRatio([119, 119, 119], [119, 119, 119])).toBe(1);
  });

  test('a known pair: #767676 on white just passes AA for body text', () => {
    expect(contrastRatio(fromHex('#767676'), fromHex('#ffffff'))).toBeCloseTo(4.54, 2);
    expect(luminance(fromHex('#ffffff'))).toBe(1);
  });

  test('large text is 24 px, or 18.66 px bold, and needs 3:1 instead of 4.5:1', () => {
    expect(isLargeText(24, 400)).toBe(true);
    expect(isLargeText(19, 700)).toBe(true);
    expect(isLargeText(19, 400)).toBe(false);
    expect(requiredRatio(true)).toBe(3);
    expect(requiredRatio(false)).toBe(4.5);
  });

  test('computed colors read with their alpha', () => {
    expect(fromComputed('rgb(10, 20, 30)')).toEqual({ rgb: [10, 20, 30], alpha: 1 });
    expect(fromComputed('rgba(0, 0, 0, 0)')).toEqual({ rgb: [0, 0, 0], alpha: 0 });
  });
});
