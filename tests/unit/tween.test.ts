import { describe, expect, test } from 'vitest';
import { stepTweens, type Tween } from '../../src/lib/tween';

describe('values that ease toward a target (src/lib/tween.ts)', () => {
  test('halfway through its time, a value is halfway there, and still moves', () => {
    const values = { a: 0, e: 0 };
    const tweens: Partial<Record<'a' | 'e', Tween>> = { a: { from: 0, to: 1, start: 0, ms: 100 } };
    expect(stepTweens(values, tweens, 50)).toBe(true);
    expect(values.a).toBe(0.5);
    expect(values.e).toBe(0);
  });

  test('arrived, it rests on its target and its tween is dropped', () => {
    const values = { a: 0 };
    const tweens: Partial<Record<'a', Tween>> = { a: { from: 0, to: 1, start: 0, ms: 100 } };
    expect(stepTweens(values, tweens, 250)).toBe(false);
    expect(values.a).toBe(1);
    expect(tweens.a).toBeUndefined();
  });

  test('a tween of no time jumps', () => {
    const values = { e: 1 };
    const tweens: Partial<Record<'e', Tween>> = { e: { from: 1, to: 0, start: 0, ms: 0 } };
    expect(stepTweens(values, tweens, 0)).toBe(false);
    expect(values.e).toBe(0);
  });
});
