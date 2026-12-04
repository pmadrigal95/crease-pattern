import type { Page } from '@playwright/test';
import { LocalKey } from '../../src/config/storage';

/**
 * Opens the page as a visitor who already chose: the identity, the theme or the pointer effect is
 * in local storage before any script runs, as src/scripts/restore-identity.ts and the Inspector
 * would find it.
 */
export const rememberChoice = async (
  page: Page,
  choice: { direction?: string; theme?: string; pointer?: string },
): Promise<void> => {
  await page.addInitScript(
    ({ keys, chosen }) => {
      if (chosen.direction) localStorage.setItem(keys.Direction, chosen.direction);
      if (chosen.theme) localStorage.setItem(keys.Theme, chosen.theme);
      if (chosen.pointer) localStorage.setItem(keys.Pointer, chosen.pointer);
    },
    { keys: LocalKey, chosen: choice },
  );
};
