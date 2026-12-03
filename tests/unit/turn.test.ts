import { describe, expect, test } from 'vitest';
import { dragTurn, restingTurn, stepTurn } from '../../src/lib/turn';

describe('spinning a figure by hand (src/lib/turn.ts)', () => {
  test('at rest it does not move', () => {
    expect(stepTurn(restingTurn(), 0)).toBe(false);
  });

  test('a drag turns it as far as the pointer moved, and sets its speed', () => {
    const turn = { ...restingTurn(), held: true, x: 100, y: 100 };
    dragTurn(turn, 150, 100);
    expect(turn.yaw).toBeCloseTo(0.4);
    expect(turn.vYaw).toBeCloseTo(0.4);
    expect(stepTurn(turn, 0)).toBe(true);
  });

  test('let go, the spin decays, then the figure eases back to its pose', () => {
    const turn = { ...restingTurn(), yaw: 0.5, vYaw: 0.1, letGo: 0 };
    stepTurn(turn, 16);
    expect(turn.vYaw).toBeCloseTo(0.094);
    for (let frame = 0; frame < 200; frame++) stepTurn(turn, 16 * frame);
    const settledYaw = turn.yaw;
    for (let frame = 0; frame < 400; frame++) stepTurn(turn, 2000 + 16 * frame);
    expect(Math.abs(turn.yaw)).toBeLessThan(Math.abs(settledYaw) / 10);
    expect(stepTurn(turn, 10_000)).toBe(false);
  });

  test('it never tips past its limit', () => {
    const turn = { ...restingTurn(), pitch: 2 };
    stepTurn(turn, 0);
    expect(turn.pitch).toBe(0.7);
  });
});
