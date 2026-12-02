import { afterEach, describe, expect, test, vi } from 'vitest';
import { currentTheme, isDark } from '../../src/lib/theme';

/** A page whose <html data-theme> is `chosen`, on a system that prefers `scheme`. */
const page = (chosen: string | null, scheme: 'light' | 'dark') => {
  vi.stubGlobal('document', { documentElement: { getAttribute: () => chosen } });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('dark') && scheme === 'dark' }));
};

afterEach(() => vi.unstubAllGlobals());

describe('the dark-theme rule (src/lib/theme.ts)', () => {
  test.each([
    [null, 'light', 'system', false],
    [null, 'dark', 'system', true],
    ['light', 'dark', 'light', false],
    ['dark', 'light', 'dark', true],
    ['sepia', 'dark', 'system', true],
  ] as const)('data-theme=%s on a %s system reads %s, dark: %s', (chosen, scheme, theme, dark) => {
    page(chosen, scheme);
    expect(currentTheme()).toBe(theme);
    expect(isDark()).toBe(dark);
  });

  test('a theme asked about directly follows the same rule', () => {
    page(null, 'dark');
    expect(isDark('light')).toBe(false);
    expect(isDark('system')).toBe(true);
  });
});
