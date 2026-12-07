import { afterEach, describe, expect, test, vi } from 'vitest';
import { store, stored } from '../../src/lib/stored';

const memoryStorage = () => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
};
const blockedStorage = {
  getItem: () => {
    throw new DOMException('Blocked', 'SecurityError');
  },
  setItem: () => {
    throw new DOMException('Blocked', 'SecurityError');
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the visitor’s answers in localStorage (src/lib/stored.ts)', () => {
  test('an answer stored is read back', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    store('pm.paper', 'chosen');
    expect(stored('pm.paper')).toBe('chosen');
  });

  test('an answer never given reads as null', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    expect(stored('pm.paper')).toBeNull();
  });

  test('blocked storage reads as null and takes a write without throwing', () => {
    vi.stubGlobal('localStorage', blockedStorage);
    expect(stored('pm.paper')).toBeNull();
    expect(() => store('pm.paper', 'skipped')).not.toThrow();
  });
});
