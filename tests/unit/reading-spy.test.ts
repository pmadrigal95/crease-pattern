import { afterEach, describe, expect, test, vi } from 'vitest';
import { followReading, readingIndex } from '../../src/lib/reading-spy';

type Callback = (entries: { target: unknown; isIntersecting: boolean }[]) => void;
let report: Callback = () => {};
let options: { rootMargin?: string } = {};

afterEach(() => vi.unstubAllGlobals());
const stubObserver = () =>
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: Callback, o: { rootMargin?: string }) {
        report = cb;
        options = o;
      }
      observe() {}
      disconnect() {}
    },
  );

describe('which part is being read (src/lib/reading-spy.ts)', () => {
  test('the last part whose top has passed the line, or none above the first', () => {
    expect(readingIndex([false, false, false])).toBe(-1);
    expect(readingIndex([true, true, false])).toBe(1);
    expect(readingIndex([true, true, true])).toBe(2);
  });

  test('the root is everything above the line, so every crossing is an event', () => {
    stubObserver();
    followReading([], 0.45, () => {});
    expect(options.rootMargin).toBe('100000px 0px -55% 0px');
  });

  test('reports a change of part once, and nothing while the same part is read', () => {
    stubObserver();
    const [a, b] = [{}, {}];
    const onRead = vi.fn();
    followReading([a, b] as Element[], 0.4, onRead);
    report([
      { target: a, isIntersecting: false },
      { target: b, isIntersecting: false },
    ]);
    report([{ target: a, isIntersecting: true }]);
    report([{ target: a, isIntersecting: true }]);
    report([{ target: b, isIntersecting: true }]);
    report([{ target: b, isIntersecting: false }]);
    expect(onRead.mock.calls.map(([i]) => i)).toEqual([-1, 0, 1, 0]);
  });
});
