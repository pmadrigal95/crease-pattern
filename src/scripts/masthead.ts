// The masthead's behavior, on every page (src/components/site/Masthead.astro imports it, so it ships
// as that page script, with no request of its own).
// The language switch, here and in the footer, and the suggestion to read in the other
// language (M5). Imported only here, so it joins this script instead of adding a request.
import { initLanguage } from './lang';
initLanguage();
// The next page loads when a link shows intent (src/scripts/prefetch.ts), in this same script.
import { initPrefetch } from './prefetch';
initPrefetch();
// A walkthrough under way continues on this page (src/components/site/walkthrough.ts). Otherwise,
// on a first visit, help shows on its own: the walkthrough on the home page, a tip beside Inspect
// elsewhere (src/components/site/first-tip.ts). It comes with the visitor's first interaction (a
// real pointer move counts) or a few seconds after the page has loaded, whichever is first: never
// during the load itself, and never again once it has shown.
try {
  if (sessionStorage.getItem('pm.walkthrough') !== null)
    void import('../components/site/walkthrough').then((m) => m.resumeWalkthrough());
  else if (localStorage.getItem('pm.tips') === null) {
    const firsts = ['scroll', 'pointerdown', 'keydown', 'pointermove'] as const;
    const listening = new AbortController();
    const arm = (e?: Event) => {
      // A pointermove with no movement is the page changing under a resting pointer (hero3d.ts).
      if (e instanceof PointerEvent && e.type === 'pointermove' && !e.movementX && !e.movementY) return;
      if (listening.signal.aborted) return;
      listening.abort();
      setTimeout(() => void import('../components/site/first-tip').then((m) => m.showFirstHelp()), 1200);
    };
    for (const type of firsts) addEventListener(type, arm, { passive: true, signal: listening.signal });
    const later = () => setTimeout(arm, 3500);
    if (document.readyState === 'complete') later();
    else addEventListener('load', later, { once: true });
  }
} catch {
  // Storage blocked: nothing to resume, and no tip.
}
// Opens the Inspector (decision 44): the button, any [data-inspector-open], Shift+I or ?inspect. Vue and the
// panel download only now, on first use; hovering the button starts that download early.
type Handle = { close(): void };
// Same rule as isTypingTarget in src/lib/keyboard.ts, kept local: this script runs on every page,
// and importing a helper shared with Precrease search would add a chained request to each one.
const isTypingTarget = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
const button = document.querySelector<HTMLButtonElement>('[data-inspector-toggle]');
let handle: Handle | null = null;
let loading = false;
const load = () => import('../components/inspector/mount');

const open = async (trigger: HTMLElement | null) => {
  if (handle || loading) return;
  loading = true;
  try {
    const { openInspector } = await load();
    handle = await openInspector(trigger, () => {
      handle = null;
      button?.setAttribute('aria-expanded', 'false');
    });
    button?.setAttribute('aria-expanded', 'true');
  } catch (error) {
    // Offline, or the manifest didn't arrive: the page stays as it was, and the next try retries.
    console.warn('Inspector could not open', error);
  } finally {
    loading = false;
  }
};
const toggle = (trigger: HTMLElement | null) => (handle ? handle.close() : open(trigger));

button?.addEventListener('click', () => toggle(button));
// Other openers on the page (the home hero's "See how this page is built") share the same panel.
for (const opener of document.querySelectorAll<HTMLElement>('[data-inspector-open]')) {
  opener.addEventListener('click', () => toggle(opener));
  opener.addEventListener('pointerenter', () => void load(), { once: true });
}
button?.addEventListener('pointerenter', () => void load(), { once: true });
// A pointer resting on the hero's figure preloads too: loading the Inspector also starts the 3D
// scene on devices that can run it (decision 50), so it's ready if the visitor opens it.
document
  .querySelector('[data-hero-fold] [data-stage]')
  ?.addEventListener('pointerenter', () => void load(), { once: true });
// The command menu (M4.7): one menu for every page, loaded on first use; hovering its button
// starts the download early. Ctrl+K everywhere, Cmd+K on Apple devices.
const commandButton = document.querySelector<HTMLButtonElement>('[data-command-open]');
const commandMenu = () => import('../components/site/command-menu');
const openCommands = () => {
  const strings = commandButton?.dataset.strings;
  if (!strings) return;
  void commandMenu()
    .then((m) => m.openCommandMenu(JSON.parse(strings) as Parameters<typeof m.openCommandMenu>[0]))
    .catch((error: unknown) => console.warn('Commands could not open', error));
};
commandButton?.addEventListener('click', () => openCommands());
commandButton?.addEventListener('pointerenter', () => void commandMenu(), { once: true });
// The tooltip names the shortcut the visitor's keyboard has.
if (commandButton && /Mac|iPhone|iPad/.test(navigator.platform))
  commandButton.title = commandButton.title.replace('Ctrl K', '⌘ K');
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  e.preventDefault();
  openCommands();
});
addEventListener('keydown', (e) => {
  if (
    !e.shiftKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.key.toLowerCase() !== 'i' ||
    isTypingTarget(e.target)
  )
    return;
  e.preventDefault();
  // Focus goes back where it was on close; with nothing focused, to the Inspect button.
  const active = document.activeElement;
  toggle(active instanceof HTMLElement && active !== document.body ? active : button);
});
if (new URLSearchParams(location.search).has('inspect')) void open(button);
// "Choose your paper" (src/components/site/PaperScene.astro): the bar's button on every page and
// the papers on the home page's hero ([data-paper-open], with the paper pressed in data-pick). Its
// code loads on first use, and hovering or focusing an opener starts the download early. While it
// loads, its template is marked pending, so the first-visit help and the language suggestion wait.
const paperScene = () => import('../components/site/paper-scene');
const paperTemplate = document.querySelector<HTMLElement>('template[data-paper-scene]');
const openPaper = (opener: HTMLElement) => {
  if (!paperTemplate || paperTemplate.dataset.pending !== undefined) return;
  paperTemplate.dataset.pending = '';
  void paperScene()
    .then((m) => m.openPaperScene(opener.dataset.pick as Parameters<typeof m.openPaperScene>[0]))
    .catch((error: unknown) => console.warn('The paper scene could not open', error))
    .finally(() => delete paperTemplate.dataset.pending);
};
for (const opener of document.querySelectorAll<HTMLElement>('[data-paper-open]')) {
  opener.addEventListener('click', () => openPaper(opener));
  for (const intent of ['pointerenter', 'focus'])
    opener.addEventListener(intent, () => void paperScene().catch(() => undefined), { once: true });
}
// The home page's offer (PaperOffer.astro), while it is open: "Keep …" answers it, and it is marked
// .away while the visitor reads past the hero, so the language suggestion knows it may take its
// turn (src/scripts/lang.ts). Once answered, the first-visit help, which waited for it, may show.
const paperOffer = document.querySelector<HTMLElement>(':root[data-paper-offer] [data-paper-table]');
const paperHero = paperOffer?.closest('.hero');
if (paperOffer && paperHero) {
  paperOffer.querySelector('[data-keep]')?.addEventListener('click', () => {
    try {
      localStorage.setItem('pm.paper', 'skipped');
    } catch {
      // Storage blocked: the answer holds for this page only.
    }
    document.documentElement.removeAttribute('data-paper-offer');
    setTimeout(() => void import('../components/site/first-tip').then((m) => m.showFirstHelp()), 1200);
  });
  new IntersectionObserver(([entry]) => paperOffer.classList.toggle('away', !entry!.isIntersecting)).observe(
    paperHero,
  );
}
// The bar's material answers the scroll (src/styles/masthead.css): data-scrolled once the page has
// moved, and --lift over the first 120 px, which Basalt & glacier's shadow grows with. One update per
// frame at most.
const mast = document.querySelector<HTMLElement>('.mast');
if (mast) {
  let frame = 0;
  const update = () => {
    frame = 0;
    mast.toggleAttribute('data-scrolled', scrollY > 8);
    mast.style.setProperty('--lift', Math.min(1, scrollY / 120).toFixed(2));
  };
  addEventListener('scroll', () => (frame ||= requestAnimationFrame(update)), { passive: true });
  update();
}
