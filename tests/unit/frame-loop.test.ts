import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { frameLoop } from '../../src/lib/frame-loop';

/** Frames the test hands out one at a time. */
let queued: (() => void)[] = [];
const nextFrame = () => queued.shift()?.();

beforeEach(() => {
  queued = [];
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => queued.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => (queued = []));
});
afterEach(() => vi.unstubAllGlobals());

describe('the frame loop (src/lib/frame-loop.ts)', () => {
  test('runs while something moves, then stops asking for frames', () => {
    let left = 3;
    const frames = vi.fn(() => --left > 0);
    frameLoop(frames).wake();
    for (let i = 0; i < 10; i++) nextFrame();
    expect(frames).toHaveBeenCalledTimes(3);
    expect(queued).toHaveLength(0);
  });

  test('waking a running loop asks for no second frame', () => {
    const loop = frameLoop(() => true);
    loop.wake();
    loop.wake();
    expect(queued).toHaveLength(1);
  });

  test('stopped, it draws nothing more, and wakes again later', () => {
    const frames = vi.fn(() => true);
    const loop = frameLoop(frames);
    loop.wake();
    loop.stop();
    nextFrame();
    expect(frames).not.toHaveBeenCalled();
    loop.wake();
    nextFrame();
    expect(frames).toHaveBeenCalledTimes(1);
  });
});
