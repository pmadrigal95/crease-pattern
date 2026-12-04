import { describe, expect, test } from 'vitest';
import { foldPoses, modelTurn, REST_SQUEEZE, restShape } from '../../src/lib/fold-pose';

const page = [
  { top: 0, h: 100, w: 800 },
  { top: 100, h: 200, w: 800 },
  { top: 300, h: 100, w: 800 },
];

describe('the folded page (src/lib/fold-pose.ts)', () => {
  test('a visit starts at rest: compact enough to read as an accordion, every crease closed', () => {
    expect(restShape(3)).toEqual({ squeeze: REST_SQUEEZE, yaw: 0, open: [false, false] });
    expect(restShape(0).open).toEqual([]);
  });

  test('closed creases alternate mountain and valley, so the page zigzags', () => {
    const { creases, transforms } = foldPoses(page, restShape(3));
    expect(creases).toEqual(['mountain', 'valley']);
    expect(transforms).toHaveLength(3);
    expect(transforms[0]).toMatch(/^translate3d\(0px, 0px, 0px\) rotateX\(50\.16\d*deg\)$/);
    expect(transforms[1]).toMatch(/rotateX\(-50\.16\d*deg\)$/);
  });

  test('an opened crease leaves the next panel in the same plane', () => {
    const { creases, transforms } = foldPoses(page, { squeeze: 1, yaw: 0, open: [true, false] });
    expect(creases).toEqual(['open', 'mountain']);
    expect(transforms[1]).toContain('rotateX(76deg)');
  });

  test('flat, every panel sits where the page put it', () => {
    const { transforms } = foldPoses(page, { squeeze: 0, yaw: 0, open: [false, false] });
    expect(transforms.every((t) => t.startsWith('translate3d(0px, 0px, 0px)'))).toBe(true);
  });

  test('the turn is a little from above, plus the visitor’s yaw', () => {
    expect(modelTurn({ squeeze: 0.5, yaw: 12, open: [] })).toBe('rotateX(-6deg) rotateY(-18deg)');
  });
});
