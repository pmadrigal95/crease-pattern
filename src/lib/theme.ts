/**
 * Light or dark, decided once for every script (the CSS says the same with its selector pair:
 * `[data-theme='dark']`, or `prefers-color-scheme: dark` while no theme is chosen). The visitor's
 * choice lives in `data-theme` on <html> (src/components/inspector/identity.ts sets it,
 * src/scripts/restore-identity.ts restores it before first paint); without one, the system's
 * scheme decides.
 */
export type Theme = 'system' | 'light' | 'dark';
export const THEMES: readonly Theme[] = ['system', 'light', 'dark'];

const DARK_SCHEME = '(prefers-color-scheme: dark)';

/** The visitor's choice: `system` when they haven't made one. */
export const currentTheme = (): Theme => {
  const chosen = document.documentElement.getAttribute('data-theme');
  return chosen === 'light' || chosen === 'dark' ? chosen : 'system';
};

/** Whether `theme` (the current one when left out) shows dark right now. */
export const isDark = (theme: Theme = currentTheme()): boolean =>
  theme === 'dark' || (theme === 'system' && matchMedia(DARK_SCHEME).matches);

/**
 * Calls `onChange` when the identity, the theme or the system's scheme changes, the three things
 * that repaint a drawing in the page's colors. `alsoClass` also follows <html>'s classes, for
 * scenes that react to the Inspector opening. Returns the function that stops watching.
 */
export const watchIdentity = (onChange: () => void, { alsoClass = false } = {}): (() => void) => {
  const attributes = new MutationObserver(onChange);
  attributes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: alsoClass ? ['data-direction', 'data-theme', 'class'] : ['data-direction', 'data-theme'],
  });
  const scheme = matchMedia(DARK_SCHEME);
  scheme.addEventListener('change', onChange);
  return () => {
    attributes.disconnect();
    scheme.removeEventListener('change', onChange);
  };
};
