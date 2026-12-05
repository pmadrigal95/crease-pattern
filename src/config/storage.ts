/**
 * Every key the site keeps in the visitor's browser, registered once. Each is written only after
 * the visitor does something that needs remembering, never sent anywhere, and listed on /privacy
 * (src/content/pages/<lang>/privacy.mdx).
 *
 * The browser scripts that use these keys spell them as string literals on purpose: they're
 * self-contained (ENGINEERING.md, "Browser scripts"), and importing this module made it a chunk of
 * its own, requested after the masthead on every page. tests/unit/storage.test.ts keeps the two in
 * step instead: every `pm.*` string in src must be registered here, every key here must be used
 * and named on /privacy.
 */

/** localStorage: remembered until the visitor clears the site's data. */
export const LocalKey = {
  /** The visual identity picked in the Inspector. */
  Direction: 'pm.direction',
  /** Light or dark, when picked in the Inspector (no key means the system's). */
  Theme: 'pm.theme',
  /** The pointer effect picked in the Inspector. */
  Pointer: 'pm.pointer',
  /** The language picked with the switch, so the home page opens in it. */
  Lang: 'pm.lang',
  /** The "read this in your language" hint, once closed. */
  LangHint: 'pm.langHint',
  /** The posts where "This helped" was pressed, so it counts once. */
  Helped: 'pm.helped',
  /** The first-visit tip, once shown. */
  Tips: 'pm.tips',
  /** The first-visit "Choose your paper" scene, once chosen or skipped (PaperScene.astro). */
  Paper: 'pm.paper',
  /** The section of each post a reader left halfway, to offer it next time (PostResume.astro). */
  Reading: 'pm.reading',
} as const;

/** sessionStorage: gone when the tab closes. */
export const SessionKey = {
  /** The walkthrough's stop, from one page to the next. */
  Walkthrough: 'pm.walkthrough',
  /** The card a page opened from, so the next page grows out of it (page-reveal.ts). */
  RevealCard: 'pm.vt.card',
} as const;

export type LocalKey = (typeof LocalKey)[keyof typeof LocalKey];
export type SessionKey = (typeof SessionKey)[keyof typeof SessionKey];
