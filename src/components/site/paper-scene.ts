/**
 * "Choose your paper" (PaperScene.astro): looking at a sheet folds it into its figure, choosing one
 * asks once, and the answer floods the site with that identity through the Inspector's own
 * transition (identity.ts). Skip, Esc or a choice answers the home page's offer (pm.paper), and
 * the visitor may come back to choose again from the masthead.
 *
 * Loaded only when the visitor opens the scene, from a paper on the hero (PaperOffer.astro) or from
 * the masthead, with its stylesheets (paper-scene.css, paper-sheets.css), which leave again with it.
 * The figures fold in 3D on a device that can run it (paper3d.ts, with the hero's device check);
 * everywhere else the sprite's open and folded drawings cross-fade, a complete scene on its own.
 */
import type { VisualDirection } from '../../config/visual-direction';
import { fill } from '../../i18n/template';
import { canRun3D, detectDevice } from '../../lib/scene3d-support';
import { isDark } from '../../lib/theme';
import type { Folds } from './paper3d';
import { bringForward, confetti } from './paper-reveal';
import sceneStyles from './paper-scene.css?url';
import sheetStyles from './paper-sheets.css?url';

interface Paper {
  id: VisualDirection;
  name: string;
  figure: { day: string; night: string };
  line: { day: string; night: string };
}
interface Strings {
  welcome: string;
  describe: string;
  hint: { hover: string; touch: string; swipe: string };
  ask: string;
  yes: string;
  take: string;
  chosen: string;
  papers: Paper[];
}
type Phase = 'look' | 'ask' | 'reveal';

/**
 * The scene's beats, in ms: the sheets are laid on the table as it opens; in the reveal the figure
 * turns, the paper bursts (the --motion-burst token), and the scene fades; the first-visit
 * help waits a while longer after it.
 */
const BEAT = { lay: 1200, turn: 900, burst: 1100, fade: 450, help: 1500 };
/** The mentor types two characters a frame. */
const TYPING = { chars: 2, everyMs: 16 };

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => matchMedia('(width < 600px)').matches;
const touch = () => matchMedia('(hover: none)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
const time = () => (isDark() ? 'night' : 'day');
// The same as src/lib/stored.ts, kept local: that helper lives in every page's script, and
// importing it here would make that script export it, growing it on every page.
const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the answer holds for this page only.
  }
};
/** A choice is always the answer; leaving without one answers only a question still open. */
const answer = (chosen: boolean) => {
  if (chosen) store('pm.paper', 'chosen');
  else if (stored('pm.paper') === null) store('pm.paper', 'skipped');
};
/** The way to look at the sheets on this device: swiping on a phone, tapping or hovering elsewhere. */
const hintFor = (hint: Strings['hint']) => (narrow() ? hint.swipe : touch() ? hint.touch : hint.hover);
/** The middle of an element on screen, where the chosen identity floods the page from. */
const centreOf = (el: Element) => {
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** The scene's stylesheets, as text. */
const fetchStyles = () =>
  Promise.all(
    [sceneStyles, sheetStyles].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The paper scene's styles didn't load (${url}: ${response.status})`);
      return response.text();
    }),
  );
/**
 * Asked for as soon as this module loads, which the masthead starts when the visitor hovers or
 * focuses an opener: the styles arrive with the code instead of after it. A failed fetch is asked
 * again when the scene opens.
 */
let styles = fetchStyles();
styles.catch(() => undefined);

/** Adopts the scene's stylesheets; the function returned takes them away again. */
const adoptStyles = async () => {
  const texts = await styles.catch(() => (styles = fetchStyles()));
  const sheets = texts.map((text) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    return sheet;
  });
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...sheets];
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => !sheets.includes(s));
  };
};

/** The mentor's box: it tells, it is never pressed. Typed out, all at once with reduced motion. */
const speaker = (line: HTMLElement, live: HTMLElement) => {
  let timer = 0;
  return (text: string) => {
    live.textContent = text;
    clearInterval(timer);
    if (calm()) return void (line.textContent = text);
    let n = 0;
    timer = window.setInterval(() => {
      n += TYPING.chars;
      line.textContent = text.slice(0, n);
      if (n >= text.length) clearInterval(timer);
    }, TYPING.everyMs);
  };
};

/** Under each sheet, the name of the figure it folds into at this hour. */
const nameFigures = (slots: HTMLElement[], papers: Paper[]) =>
  slots.forEach((slot, i) => (slot.querySelector('[data-fig]')!.textContent = papers[i]!.figure[time()]));

/** Every line Pablo may say in this visit, laid invisibly under the one he is saying (.ghost). */
const reserve = (say: HTMLElement, t: Strings) => {
  const lines = [
    t.welcome,
    ...t.papers.flatMap((p) => [
      fill(t.describe, { name: p.name, line: p.line[time()] }),
      fill(t.ask, { name: p.name }),
      fill(t.chosen, { name: p.name }),
    ]),
  ];
  for (const text of lines) {
    const ghost = document.createElement('p');
    ghost.className = 'ghost';
    ghost.textContent = text;
    say.append(ghost);
  }
};

/** The scene's parts, found once in the cloned template. */
const parts = (dialog: HTMLDialogElement) => {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;
  return {
    dialog,
    layers: [...dialog.querySelectorAll<HTMLElement>('.table i')],
    sayBox: $('[data-say]'),
    row: $('[data-row]'),
    slots: [...dialog.querySelectorAll<HTMLButtonElement>('.slot')],
    dots: [...dialog.querySelectorAll<HTMLElement>('[data-dots] i')],
    say: speaker($('[data-line]'), $('[data-live]')),
    hint: $('[data-hint]'),
    hintRow: $('[data-hint-row]'),
    ask: $('[data-ask]'),
    yes: $<HTMLButtonElement>('[data-yes]'),
    no: $<HTMLButtonElement>('[data-no]'),
    skip: $<HTMLButtonElement>('[data-skip]'),
  };
};
type Parts = ReturnType<typeof parts>;

type Choice = { id: VisualDirection; from: { x: number; y: number } };

/** The scene's way out, set when it opens: its stylesheets go with it. */
let unadopt = () => {};

/**
 * Leaves the scene and takes its stylesheets away with it; with a choice, the page takes that
 * identity from where the figure stood. The hero's offer is answered while the scene still covers
 * it, so the scene fades onto the hero's figure.
 */
const leave = async (dialog: HTMLDialogElement, folds: Folds | null, choice?: Choice) => {
  answer(Boolean(choice));
  document.documentElement.removeAttribute('data-paper-offer');
  dialog.classList.add('leaving');
  await wait(BEAT.fade);
  dialog.close();
  dialog.remove();
  unadopt();
  folds?.dispose();
  if (choice) {
    const { setDirection, currentDirection } = await import('../inspector/identity');
    if (choice.id === currentDirection()) store('pm.direction', choice.id);
    else setDirection(choice.id, choice.from);
  }
  // The first-visit help (first-tip.ts) waited for the scene; now it may show.
  if (stored('pm.tips') === null)
    setTimeout(() => void import('./first-tip').then((m) => m.showFirstHelp()), BEAT.help);
};

/** What happens in the scene: looking, asking, choosing, leaving. */
const ritual = (ui: Parts, t: Strings) => {
  let phase: Phase = 'look';
  let looking = -1;
  let folds: Folds | null = null;
  let folding: Promise<void> | null = null;
  const setPhase = (p: Phase) => (ui.dialog.dataset.phase = phase = p);
  const paper = () => t.papers[looking]!;

  // The figures fold in 3D once the visitor has touched the scene, on a device that can run it:
  // never while the page is still loading.
  let awake = false;
  const wake3d = () => {
    if (!awake || folding || !canRun3D(detectDevice())) return;
    folding = import('./paper3d').then((m) => {
      folds = m.mountFolds(ui.slots, t.papers, calm);
      folds.look(looking);
    });
  };
  /** The buttons take the hint's place: "yes" with its label, "no" only where it may be declined. */
  const showAsk = (label: string, declinable: boolean) => {
    ui.hintRow.hidden = true;
    ui.ask.hidden = false;
    ui.no.hidden = !declinable;
    ui.yes.textContent = fill(label, { figure: paper().figure[time()] });
  };
  // On a phone the sheet in the middle is the one looked at, and choosing it is one tap.
  const offer = () => showAsk(t.take, false);
  /** Puts sheet i in front: checked, focusable, its light under the table, folded. */
  const select = (i: number, focus: boolean) => {
    looking = (i + ui.slots.length) % ui.slots.length;
    ui.slots.forEach((s, j) => {
      s.setAttribute('aria-checked', String(j === looking));
      s.tabIndex = j === looking ? 0 : -1;
    });
    ui.dots.forEach((d, j) => d.setAttribute('aria-current', String(j === looking)));
    ui.layers.forEach((l, j) => l.classList.toggle('on', j === looking));
    if (focus) ui.slots[looking]!.focus();
    folds?.look(looking);
    wake3d();
  };
  // Only while looking: once a paper is asked about, the question holds it, so a pointer passing
  // over another sheet can't change what "yes" chooses.
  const look = (i: number, focus = false) => {
    if (phase !== 'look') return;
    select(i, focus);
    ui.say(fill(t.describe, { name: paper().name, line: paper().line[time()] }));
    if (narrow()) offer();
  };
  const rest = () => {
    if (phase !== 'look' || narrow()) return;
    ui.slots.forEach((s) => s.setAttribute('aria-checked', 'false'));
    ui.layers.forEach((l) => l.classList.remove('on'));
    folds?.look(-1);
    ui.say(t.welcome);
  };
  const askFor = (i: number) => {
    if (narrow()) {
      const behavior = calm() ? 'auto' : 'smooth';
      if (i !== looking) ui.slots[i]!.scrollIntoView({ behavior, inline: 'center', block: 'nearest' });
      return;
    }
    // A click on another sheet while asking asks about that one instead.
    select(i, false);
    setPhase('ask');
    ui.say(fill(t.ask, { name: paper().name }));
    showAsk(t.yes, true);
    ui.yes.focus();
  };
  const back = () => {
    ui.ask.hidden = true;
    ui.hintRow.hidden = false;
    setPhase('look');
    look(looking, true);
  };

  const close = (choice?: Choice) => leave(ui.dialog, folds, choice);
  const reveal = async () => {
    const slot = ui.slots[looking]!;
    const { id, name } = paper();
    ui.ask.hidden = true;
    setPhase('reveal');
    const grow = bringForward(slot);
    ui.say(fill(t.chosen, { name }));
    folds?.spin(looking);
    await wait(BEAT.turn);
    if (!calm()) confetti(slot, grow);
    await wait(BEAT.burst);
    await close({ id, from: centreOf(slot.querySelector('.stage')!) });
  };

  const wake = () => {
    awake = true;
    wake3d();
  };
  return { look, rest, askFor, back, close, reveal, wake, phase: () => phase, looking: () => looking };
};

/** Hover and focus look, a click or Enter asks, arrows move, Esc answers, a swipe centres. */
const bind = (ui: Parts, r: ReturnType<typeof ritual>) => {
  const index = (e: Event) => {
    const slot = (e.target as Element).closest('.slot');
    return slot ? ui.slots.indexOf(slot as HTMLButtonElement) : -1;
  };
  for (const type of ['pointerover', 'pointerdown', 'keydown', 'touchstart'])
    ui.dialog.addEventListener(type, r.wake, { once: true, passive: true });
  ui.row.addEventListener('scroll', r.wake, { once: true, passive: true });
  // The scene opens under a resting pointer, and the browser reports the sheet that appears under
  // it as hovered: only a pointer that moves looks, so the paper pressed on the hero stays in front.
  let moved = false;
  ui.row.addEventListener('pointermove', (e) => {
    moved ||= e.movementX !== 0 || e.movementY !== 0;
    if (moved && index(e) >= 0 && index(e) !== r.looking() && !touch()) r.look(index(e));
  });
  ui.row.addEventListener('pointerleave', () => {
    if (moved && !ui.dialog.querySelector('.slot:focus-visible')) r.rest();
  });
  ui.row.addEventListener('focusin', (e) => {
    if (index(e) >= 0 && r.phase() === 'look') r.look(index(e));
  });
  ui.row.addEventListener('click', (e) => {
    if (index(e) >= 0 && r.phase() !== 'reveal') r.askFor(index(e));
  });
  ui.row.addEventListener('keydown', (e) => {
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[
      e.key
    ];
    if (!step || r.phase() !== 'look') return;
    e.preventDefault();
    r.look(Math.max(r.looking(), 0) + step, true);
  });
  ui.yes.addEventListener('click', () => void r.reveal());
  ui.no.addEventListener('click', r.back);
  ui.skip.addEventListener('click', () => void r.close());
  ui.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (r.phase() === 'ask') r.back();
    else if (r.phase() === 'look') void r.close();
  });
  // A browser may close the dialog itself, ignoring the cancel above (a repeated Esc with no
  // click in between): that is a skip too, so it is remembered and the scene is cleared away. A
  // reveal already under way finishes on its own and leaves with the choice.
  ui.dialog.addEventListener('close', () => {
    if (!ui.dialog.classList.contains('leaving') && r.phase() !== 'reveal') void r.close();
  });
  const centred = new IntersectionObserver(
    (entries) => {
      if (!narrow()) return;
      for (const e of entries) if (e.isIntersecting) r.look(ui.slots.indexOf(e.target as HTMLButtonElement));
    },
    { root: ui.row, rootMargin: '0px -45% 0px -45%' },
  );
  ui.slots.forEach((s) => centred.observe(s));
};

/** Starts on the paper the visitor pressed: looked at, and on a phone in the middle of the row. */
const startOn = (ui: Parts, r: ReturnType<typeof ritual>, pick: number) => {
  if (narrow() && pick > 0)
    ui.slots[pick]!.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });
  if (pick >= 0 || narrow()) r.look(Math.max(pick, 0));
};

/** Opens the scene, with `pick` (a paper pressed on the hero) in front when given. */
export const openPaperScene = async (pick?: VisualDirection): Promise<void> => {
  const template = document.querySelector<HTMLTemplateElement>('template[data-paper-scene]');
  if (!template || document.querySelector('dialog.paper-scene')) return;
  unadopt = await adoptStyles();
  const t = JSON.parse(template.dataset.strings ?? '{}') as Strings;
  const dialog = (template.content.cloneNode(true) as DocumentFragment).querySelector('dialog')!;
  document.body.append(dialog);
  const ui = parts(dialog);
  const r = ritual(ui, t);
  bind(ui, r);
  nameFigures(ui.slots, t.papers);
  reserve(ui.sayBox, t);
  ui.hint.textContent = hintFor(t.hint);
  if (!calm()) dialog.classList.add('arriving', 'laying');
  dialog.showModal();
  ui.say(t.welcome);
  startOn(
    ui,
    r,
    t.papers.findIndex((p) => p.id === pick),
  );
  // Comes in once it is on screen: the table fades up, then the sheets are laid one by one.
  requestAnimationFrame(() => requestAnimationFrame(() => dialog.classList.remove('arriving')));
  setTimeout(() => dialog.classList.remove('laying'), BEAT.lay);
};
