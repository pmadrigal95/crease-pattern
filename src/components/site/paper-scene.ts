/**
 * "Choose your paper", the home page's first-visit scene (PaperScene.astro): looking at a sheet
 * folds it into its figure, choosing one asks once, and the answer floods the page with that
 * identity through the Inspector's own transition (identity.ts). Skip, Esc or a choice is
 * remembered (pm.paper), and the scene never shows again.
 *
 * Loaded only when the scene will show, with its stylesheets (paper-scene.css, paper-sheets.css).
 * The figures fold in 3D on a device that can run it (paper3d.ts, with the hero's device check);
 * everywhere else the sprite's open and folded drawings cross-fade, a complete scene on its own.
 */
import type { VisualDirection } from '../../config/visual-direction';
import { fill } from '../../i18n/template';
import { canRun3D, detectDevice } from '../../lib/scene3d-support';
import { isDark } from '../../lib/theme';
import { cssVars, forTheme, type PaperPalette } from './paper-colors';
import type { Folds } from './paper3d';
import sceneStyles from './paper-scene.css?url';
import sheetStyles from './paper-sheets.css?url';

interface Paper {
  id: VisualDirection;
  name: string;
  figure: { day: string; night: string };
  line: { day: string; night: string };
  colors: PaperPalette;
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

/** The reveal's beats, in ms: the figure turns, the paper bursts, the scene fades. */
const BEAT = { turn: 900, burst: 1100, fade: 450 };
/** How the chosen sheet comes forward: its height on screen, and how much it grows. */
const STAGE = { height: 0.44, grow: { narrow: 1.35, wide: 1.7 } };
/** The mentor types two characters a frame. */
const TYPING = { chars: 2, everyMs: 16 };
const CONFETTI = 18;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => matchMedia('(width < 600px)').matches;
const touch = () => matchMedia('(hover: none)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
const time = () => (isDark() ? 'night' : 'day');
const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the answer holds for this page only.
  }
};

const adoptStyles = async () => {
  const sheets = await Promise.all(
    [sceneStyles, sheetStyles].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The paper scene's styles didn't load (${url}: ${response.status})`);
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(await response.text());
      return sheet;
    }),
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...sheets];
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

/** Each sheet in its identity's colours, whatever the page's: the sprite and the mat read these. */
const paint = (slots: HTMLElement[], papers: Paper[]) =>
  slots.forEach((slot, i) => {
    for (const [name, value] of Object.entries(cssVars(forTheme(papers[i]!.colors))))
      slot.style.setProperty(name, value);
    slot.querySelector('[data-fig]')!.textContent = papers[i]!.figure[time()];
  });

/** Paper triangles thrown from the chosen figure. */
const confetti = (slot: HTMLElement) => {
  if (calm()) return;
  const burst = document.createElement('span');
  burst.className = 'burst';
  for (let k = 0; k < CONFETTI; k++) {
    const piece = document.createElement('i');
    piece.style.setProperty('--a', `${(k * 360) / CONFETTI + (k % 3) * 7}deg`);
    piece.style.setProperty('--r', `${-110 - (k % 4) * 28}px`);
    piece.style.setProperty('--s', `${0.6 + (k % 3) * 0.3}`);
    burst.append(piece);
  }
  slot.append(burst);
};

/** The scene's parts, found once in the cloned template. */
const parts = (dialog: HTMLDialogElement) => {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;
  return {
    dialog,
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

/** Leaves the scene; with a choice, the page takes that identity from where the figure stood. */
const leave = async (dialog: HTMLDialogElement, folds: Folds | null, choice?: Choice) => {
  remember('pm.paper', choice ? 'chosen' : 'skipped');
  dialog.classList.add('leaving');
  await wait(BEAT.fade);
  dialog.close();
  dialog.remove();
  folds?.dispose();
  if (choice) {
    const { setDirection, currentDirection } = await import('../inspector/identity');
    if (choice.id === currentDirection()) remember('pm.direction', choice.id);
    else setDirection(choice.id, choice.from);
  }
  // The first-visit help (first-tip.ts) waited for the scene; now it may show.
  try {
    if (localStorage.getItem('pm.tips') === null)
      setTimeout(() => void import('./first-tip').then((m) => m.showFirstHelp()), 1500);
  } catch {
    // Storage blocked: no tip.
  }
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
  // On a phone the sheet in the middle is the one looked at, and choosing it is one tap.
  const offer = () => {
    ui.hintRow.hidden = true;
    ui.ask.hidden = false;
    ui.no.hidden = true;
    ui.yes.textContent = fill(t.take, { figure: paper().figure[time()] });
  };
  const look = (i: number, focus = false) => {
    if (phase === 'reveal') return;
    looking = (i + ui.slots.length) % ui.slots.length;
    ui.slots.forEach((s, j) => {
      s.setAttribute('aria-checked', String(j === looking));
      s.tabIndex = j === looking ? 0 : -1;
    });
    ui.dots.forEach((d, j) => d.setAttribute('aria-current', String(j === looking)));
    if (focus) ui.slots[looking]!.focus();
    folds?.look(looking);
    wake3d();
    if (phase !== 'look') return;
    ui.say(fill(t.describe, { name: paper().name, line: paper().line[time()] }));
    if (narrow()) offer();
  };
  const rest = () => {
    if (phase !== 'look' || narrow()) return;
    ui.slots.forEach((s) => s.setAttribute('aria-checked', 'false'));
    folds?.look(-1);
    ui.say(t.welcome);
  };
  const askFor = (i: number) => {
    if (narrow()) {
      const behavior = calm() ? 'auto' : 'smooth';
      if (i !== looking) ui.slots[i]!.scrollIntoView({ behavior, inline: 'center', block: 'nearest' });
      return;
    }
    look(i);
    setPhase('ask');
    ui.say(fill(t.ask, { name: paper().name }));
    ui.hintRow.hidden = true;
    ui.ask.hidden = false;
    ui.no.hidden = false;
    ui.yes.textContent = fill(t.yes, { figure: paper().figure[time()] });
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
    slot.classList.add('chosen');
    const box = slot.getBoundingClientRect();
    const dx = innerWidth / 2 - (box.left + box.width / 2);
    const dy = innerHeight * STAGE.height - (box.top + box.height / 2);
    slot.style.setProperty('translate', `${dx}px ${dy}px`);
    slot.style.setProperty('scale', String(narrow() ? STAGE.grow.narrow : STAGE.grow.wide));
    ui.say(fill(t.chosen, { name }));
    folds?.spin(looking);
    await wait(BEAT.turn);
    confetti(slot);
    await wait(BEAT.burst);
    const stage = slot.querySelector('.stage')!.getBoundingClientRect();
    await close({ id, from: { x: stage.left + stage.width / 2, y: stage.top + stage.height / 2 } });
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
  ui.row.addEventListener('pointerover', (e) => {
    if (index(e) >= 0 && !touch()) r.look(index(e));
  });
  ui.row.addEventListener('pointerleave', () => {
    if (!ui.dialog.querySelector('.slot:focus-visible')) r.rest();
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

export const openPaperScene = async (): Promise<void> => {
  const template = document.querySelector<HTMLTemplateElement>('template[data-paper-scene]');
  if (!template) return;
  await adoptStyles();
  const t = JSON.parse(template.dataset.strings ?? '{}') as Strings;
  const dialog = (template.content.cloneNode(true) as DocumentFragment).querySelector('dialog')!;
  document.body.append(dialog);
  const ui = parts(dialog);
  const r = ritual(ui, t);
  bind(ui, r);
  paint(ui.slots, t.papers);
  ui.hint.textContent = narrow() ? t.hint.swipe : touch() ? t.hint.touch : t.hint.hover;
  dialog.showModal();
  ui.say(t.welcome);
  if (narrow()) r.look(0);
};
