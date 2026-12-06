/**
 * The visitor's language (M5, decision 2: suggest, then remember). Nothing here redirects a page:
 *
 * - Choosing a language with a switch (masthead, footer, the suggestion, ⌘K) is remembered in
 *   localStorage as `pm.lang`, and only then; restore-identity.ts reads it to open the home page
 *   in that language. A first visit and a shared link always open the page they point to.
 * - A page with a pair in the browser's preferred language suggests it, after the first scroll,
 *   when the visitor hasn't chosen a language yet. Dismissing it is remembered as `pm.langHint`.
 *   A first visit asks for one thing at a time, and the suggestion comes last: after the paper
 *   invitation (PaperScene.astro) and the first-visit help (first-tip.ts) have been answered.
 *
 * Both are declared on /privacy. No cookies.
 */
import { preferredLang } from '../i18n/routing';

export const LANG_KEY = 'pm.lang';
const HINT_KEY = 'pm.langHint';
/** How long a page that is never scrolled waits before it suggests its pair. */
const SUGGEST_DELAY = 8000;
/** The pause after the visitor answers something else, so the suggestion doesn't arrive with it. */
const AFTER_OTHERS = 1200;

// Storage can be unavailable (private modes, blocked site data): the switch still navigates.
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* not remembered */
  }
};

/** Remembers an explicit language choice. */
export const rememberLang = (lang: string) => write(LANG_KEY, lang);

const shown = (selector: string) => !!document.querySelector(selector)?.getClientRects().length;
/**
 * Something else on a first visit is asking, or is still to come: the paper invitation or its
 * scene, the walkthrough or the tip (a .cm-card), the Inspector, or the first-visit help, due
 * while it hasn't shown yet and the Inspect button it points at is on screen (first-tip.ts).
 */
const othersAsking = () => {
  try {
    if (sessionStorage.getItem('pm.walkthrough') !== null) return true;
    if (localStorage.getItem('pm.tips') === null && shown('[data-inspector-toggle]')) return true;
  } catch {
    // Storage blocked: no help and no walkthrough to wait for.
  }
  return (
    document.documentElement.classList.contains('inspecting') ||
    document.querySelector('[data-paper-invite], dialog.paper-scene, .cm-card') !== null
  );
};

/** Runs `then` once nothing else is asking, a beat after the last of them leaves. */
const whenQuiet = (then: () => void) => {
  if (!othersAsking()) return then();
  let beat: ReturnType<typeof setTimeout> | undefined;
  const watch = new MutationObserver(() => {
    clearTimeout(beat);
    if (othersAsking()) return;
    beat = setTimeout(() => {
      if (othersAsking()) return;
      watch.disconnect();
      then();
    }, AFTER_OTHERS);
  });
  // The others come and go as elements (the invitation, the scene, the card), and the Inspector
  // as a class on the root.
  watch.observe(document.body, { childList: true, subtree: true });
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
};

export const initLanguage = (): void => {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch]'))
    link.addEventListener('click', () => rememberLang(link.dataset.langSwitch ?? ''));

  if (read(LANG_KEY) || read(HINT_KEY)) return;
  const preferred = preferredLang(navigator.languages);
  const hint = preferred && document.querySelector<HTMLElement>(`[data-lang-suggest="${preferred}"]`);
  if (!hint) return;
  // Not over the first view, where the reader is taking in the title: it comes with the first
  // scroll, or after a while on a page too short to scroll. If something else is asking for the
  // visitor's attention then, it waits until that has been answered.
  const due = () => {
    removeEventListener('scroll', due);
    clearTimeout(timer);
    whenQuiet(() => (hint.hidden = false));
  };
  const timer = setTimeout(due, SUGGEST_DELAY);
  addEventListener('scroll', due, { passive: true });
  hint.querySelector('[data-lang-dismiss]')?.addEventListener('click', () => {
    write(HINT_KEY, 'dismissed');
    hint.hidden = true;
  });
};
