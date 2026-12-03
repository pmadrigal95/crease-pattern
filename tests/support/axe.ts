import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** The standard every page is held to: WCAG 2.2 AA, and the levels under it. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

/** Runs axe on the page, or only inside `scope` (a selector), and expects no violation. */
export const expectNoAxeViolations = async (page: Page, scope?: string): Promise<void> => {
  const axe = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  const { violations } = await (scope ? axe.include(scope) : axe).analyze();
  expect(violations).toEqual([]);
};
