/**
 * The visitor's language (M5, decision 2: suggest, then remember). Nothing here redirects a page:
 *
 * - Choosing a language with a switch (masthead, footer, the suggestion, ⌘K) is remembered in
 *   localStorage as `pm.lang`, and only then; restore-identity.ts reads it to open the home page
 *   in that language. A first visit and a shared link always open the page they point to.
 * - A page with a pair in the browser's preferred language suggests it, after the first scroll,
 *   when the visitor hasn't chosen a language yet. Dismissing it is remembered as `pm.langHint`.
 *   A first visit asks for one thing at a time, and the suggestion comes last: after the paper
 *   invitation (PaperScene.astro) has been answered or tucked away, and the first-visit help
 *   (first-tip.ts) has been answered.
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
 * Something else on a first visit is asking, or is still to come: the paper scene, the walkthrough
 * or the tip (a .cm-card), the Inspector, the home page's paper offer while the hero is on screen
 * (once the visitor reads past it, it asks nothing, and the help waits for it), or the
 * first-visit help, due while it hasn't shown yet and the Inspect button it points at is on screen
 * (first-tip.ts).
 */
const othersAsking = () => {
  if (
    document.documentElement.classList.contains('inspecting') ||
    document.querySelector('dialog.paper-scene, template[data-paper-scene][data-pending], .cm-card')
  )
    return true;
  const offer = document.querySelector(':root[data-paper-offer] [data-paper-table]');
  if (offer) return !offer.classList.contains('away');
  try {
    if (sessionStorage.getItem('pm.walkthrough') !== null) return true;
    return localStorage.getItem('pm.tips') === null && shown('[data-inspector-toggle]');
  } catch {
    // Storage blocked: no help and no walkthrough to wait for.
    return false;
  }
};

/**
 * Keeps the suggestion to one thing at a time: it shows once nothing else is asking, a beat after
 * the last of them leaves, and steps aside whenever one asks again (the paper offer coming back with
 * the top of the page). Returns the way to stop, for when it's dismissed.
 */
const takeTurns = (hint: HTMLElement) => {
  hint.hidden = othersAsking();
  let beat: ReturnType<typeof setTimeout> | undefined;
  // At most once a frame: the page may change on every frame (a typing line, an animation), and
  // asking reads layout.
  let frame = 0;
  const check = () => {
    frame = 0;
    clearTimeout(beat);
    if (othersAsking()) hint.hidden = true;
    else if (hint.hidden) beat = setTimeout(() => (hint.hidden = othersAsking()), AFTER_OTHERS);
  };
  const watch = new MutationObserver(() => (frame ||= requestAnimationFrame(check)));
  // The others come and go as elements (the scene, the card), the Inspector and the paper offer as
  // attributes of the root, and the offer steps away (.away) as a class of its own.
  watch.observe(document.body, { childList: true, subtree: true });
  watch.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-paper-offer'],
  });
  const offer = document.querySelector('[data-paper-table]');
  if (offer) watch.observe(offer, { attributes: true, attributeFilter: ['class'] });
  return () => {
    clearTimeout(beat);
    cancelAnimationFrame(frame);
    watch.disconnect();
  };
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
  let stop = () => {};
  const due = () => {
    removeEventListener('scroll', due);
    clearTimeout(timer);
    stop = takeTurns(hint);
  };
  const timer = setTimeout(due, SUGGEST_DELAY);
  addEventListener('scroll', due, { passive: true });
  hint.querySelector('[data-lang-dismiss]')?.addEventListener('click', () => {
    write(HINT_KEY, 'dismissed');
    stop();
    hint.hidden = true;
  });
};
