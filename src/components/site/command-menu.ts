/**
 * ⌘K (M4.7): one menu, one shortcut, every page. Loaded with a dynamic import the first time a
 * visitor presses Ctrl/Cmd+K or the commands button (src/components/site/Masthead.astro); its
 * weight has its own budget (commandMenu, src/config/quality.ts). It finds pages, their sections
 * and Precrease posts from /commands.json (scripts/build-command-index.ts), and runs a few
 * actions: inspect the page, switch theme or identity, copy the email address, or hand a query to
 * Precrease's full-text search.
 *
 * A native <dialog> keeps focus inside and closes on Escape; the input is a combobox and the
 * options a listbox, so arrow keys move through them while typing.
 */
import styles from './command-menu.css?inline';
import { rank, type Searchable } from '../../lib/command-match';
import { setDirection, setTheme } from '../inspector/identity';
import type { Theme } from '../../lib/theme';
import { allVisualDirections, type VisualDirection } from '../../config/visual-direction';
import { fill } from '../../i18n/template';
import { padNumber } from '../../lib/format';
import { commandIndexPath, langOfPath, localize } from '../../i18n/routing';

export interface CommandStrings {
  label: string;
  placeholder: string;
  /** For a phone, where the long one would be cut. */
  placeholderShort: string;
  groups: { actions: string; pages: string; sections: string; posts: string };
  actions: {
    inspect: string;
    walkthrough: string;
    paper: string;
    light: string;
    dark: string;
    system: string;
    identity: string;
    copyEmail: string;
    searchPosts: string;
    subscribe: string;
  };
  copied: string;
  empty: string;
  hint: string;
  one: string;
  many: string;
  number: string;
  /** The Inspector's keyboard shortcut, as this language names the keys. */
  inspectShortcut: string;
  email: string;
  /** The newsletter's page in this language, while it's open (Masthead.astro). */
  subscribe?: string | undefined;
  /** Read this page in each other language, worded in that language. */
  languages: { lang: string; label: string }[];
  /** Each identity's name, in the page's language. */
  identities: Record<VisualDirection, string>;
}

interface Index {
  pages: { title: string; href: string; sections: { title: string; href: string }[] }[];
  posts: { title: string; href: string; number: number; description: string }[];
}

interface Command extends Searchable {
  group: keyof CommandStrings['groups'];
  /** A shortcut or a place, shown at the end of the row. */
  aside?: string;
  /** The aside is a keyboard shortcut, hidden on touch screens. */
  keys?: true;
  run: () => void;
}

let index: Promise<Index> | null = null;
/** Starts (or reuses) the index's download; a failed one is forgotten, so the next open retries. */
const loadIndex = (): Promise<Index> => {
  index ??= fetch(commandIndexPath(langOfPath(location.pathname)))
    .then((r) => (r.ok ? (r.json() as Promise<Index>) : Promise.reject(new Error(`commands: ${r.status}`))))
    .catch((error: unknown) => {
      index = null;
      throw error;
    });
  return index;
};

let menu: { open: () => void } | null = null;

/** Opens the menu, building it the first time. */
export const openCommandMenu = (strings: CommandStrings) => {
  menu ??= build(strings);
  menu.open();
};

/** The dialog and its parts, appended to the page once. */
const createDialog = (t: CommandStrings) => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };
  // closedby="any": a click outside or Esc closes it, natively (Modern Web Guidance, dialog).
  const dialog = element('dialog', { class: 'cmdk', 'aria-label': t.label, closedby: 'any' });
  const input = element('input', {
    type: 'text',
    placeholder: matchMedia('(width <= 480px)').matches ? t.placeholderShort : t.placeholder,
    autocomplete: 'off',
    spellcheck: 'false',
    role: 'combobox',
    'aria-label': t.label,
    'aria-expanded': 'true',
    'aria-controls': 'cmdk-list',
    'aria-autocomplete': 'list',
  });
  const list = element('div', {
    id: 'cmdk-list',
    class: 'cmdk-list',
    role: 'listbox',
    'aria-label': t.label,
  });
  const status = element('p', { class: 'cmdk-status', role: 'status' });
  const hint = element('p', { class: 'cmdk-hint', 'aria-hidden': 'true' });
  hint.textContent = t.hint;
  dialog.append(input, list, status, hint);
  document.body.append(dialog);
  return { dialog, input, list, status };
};

const go = (href: string) => () => location.assign(href);

/**
 * What the menu can do on any page: inspect, the walkthrough, choose the paper, theme, identity,
 * language, get Precrease by email, copy the email address.
 */
const actionCommands = (t: CommandStrings, status: HTMLElement): Command[] => {
  const center = () => ({ x: innerWidth / 2, y: innerHeight / 2 });
  return [
    {
      group: 'actions',
      label: t.actions.inspect,
      aside: t.inspectShortcut,
      keys: true,
      run: () => document.querySelector<HTMLButtonElement>('[data-inspector-toggle]')?.click(),
    },
    {
      group: 'actions',
      label: t.actions.walkthrough,
      context: 'tour recorrido',
      run: () => void import('./walkthrough').then((m) => m.startWalkthrough()),
    },
    {
      group: 'actions',
      label: t.actions.paper,
      context: 'papel paper identity identidad',
      // The masthead's "Choose your paper": on a phone it isn't in the bar, and this is its way in.
      run: () => document.querySelector<HTMLButtonElement>('.mast [data-paper-open]')?.click(),
    },
    ...(['light', 'dark', 'system'] as Theme[]).map((theme) => ({
      group: 'actions' as const,
      label: t.actions[theme],
      context: 'theme',
      run: () => setTheme(theme, center()),
    })),
    ...allVisualDirections.map((id) => ({
      group: 'actions' as const,
      label: fill(t.actions.identity, { name: t.identities[id] }),
      context: 'identity',
      run: () => setDirection(id, center()),
    })),
    ...t.languages.map(({ lang, label }) => ({
      group: 'actions' as const,
      label,
      context: `language idioma ${lang}`,
      // The masthead's switch: it knows this page's pair and remembers the choice.
      run: () => document.querySelector<HTMLAnchorElement>(`.mast [data-lang-switch="${lang}"]`)?.click(),
    })),
    ...(t.subscribe
      ? [
          {
            group: 'actions' as const,
            label: t.actions.subscribe,
            context: 'newsletter email correo boletín suscribirse subscribe',
            run: go(t.subscribe),
          },
        ]
      : []),
    {
      group: 'actions',
      label: t.actions.copyEmail,
      context: 'contact mail',
      run: () => {
        void navigator.clipboard?.writeText(t.email).then(() => (status.textContent = t.copied));
      },
    },
  ];
};

/** Where the menu can go: pages, their sections and posts, from /commands.json. */
const placeCommands = ({ pages, posts }: Index, t: CommandStrings): Command[] => {
  const number = (n: number) => fill(t.number, { number: padNumber(n) });
  return [
    ...pages.map((p) => ({ group: 'pages' as const, label: p.title, aside: p.href, run: go(p.href) })),
    ...pages.flatMap((p) =>
      p.sections.map((s) => ({
        group: 'sections' as const,
        label: s.title,
        context: p.title,
        aside: p.title,
        run: go(s.href),
      })),
    ),
    ...posts.map((p) => ({
      group: 'posts' as const,
      label: p.title,
      context: `${number(p.number)} ${p.description}`,
      aside: number(p.number),
      run: go(p.href),
    })),
  ];
};

/** With a query, the last option hands it to Precrease's full-text search. */
const searchCommand = (query: string, t: CommandStrings): Command => ({
  group: 'posts',
  label: fill(t.actions.searchPosts, { query }),
  run: go(`${localize('/precrease', langOfPath(location.pathname))}?q=${encodeURIComponent(query)}`),
});

const optionId = (i: number) => `cmdk-option-${i}`;

/** The listbox's options, grouped under their headings; `on` hears a pointer moving over or clicking one. */
const renderOptions = (
  list: HTMLElement,
  shown: readonly Command[],
  t: CommandStrings,
  on: (i: number, how: 'move' | 'click') => void,
) => {
  const groups = new Map<string, HTMLElement>();
  list.replaceChildren();
  shown.forEach((command, i) => {
    let group = groups.get(command.group);
    if (!group) {
      group = document.createElement('div');
      group.setAttribute('role', 'group');
      const heading = document.createElement('p');
      heading.className = 'cmdk-group';
      heading.id = `cmdk-group-${command.group}`;
      heading.textContent = t.groups[command.group];
      group.setAttribute('aria-labelledby', heading.id);
      group.append(heading);
      groups.set(command.group, group);
      list.append(group);
    }
    const option = document.createElement('div');
    option.id = optionId(i);
    option.className = 'cmdk-option';
    option.setAttribute('role', 'option');
    const label = document.createElement('span');
    label.textContent = command.label;
    option.append(label);
    if (command.aside) {
      const aside = document.createElement('span');
      aside.className = command.keys ? 'cmdk-aside cmdk-keys' : 'cmdk-aside';
      aside.textContent = command.aside;
      option.append(aside);
    }
    option.addEventListener('pointermove', () => on(i, 'move'));
    option.addEventListener('click', () => on(i, 'click'));
    group.append(option);
  });
};

/**
 * Where closedby isn't supported (Safari): a press and release outside the box closes the dialog.
 * The pointer's position, not the target: the dialog is also the target of its own padding.
 */
const lightDismissFallback = (dialog: HTMLDialogElement) => {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => (pressedOutside = outside(e)));
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e)) dialog.close();
  });
};

/** What a query shows: its matches and a search for it; without one, actions and pages only. */
const shownFor = (query: string, matched: Command[], t: CommandStrings): Command[] =>
  query
    ? [...matched, searchCommand(query, t)]
    : matched.filter((c) => c.group === 'actions' || c.group === 'pages');

/** The menu: what's shown for the query, which option is active, and the keys that move it. */
const build = (t: CommandStrings) => {
  const { dialog, input, list, status } = createDialog(t);
  const actions = actionCommands(t, status);
  let places: Command[] = [];
  const indexReady = loadIndex()
    .then((index) => void (places = placeCommands(index, t)))
    .catch(() => undefined); // offline: the actions still work

  let shown: Command[] = [];
  let active = 0;
  const render = () => {
    const query = input.value.trim();
    shown = shownFor(query, rank([...actions, ...places], query), t);
    active = Math.min(active, Math.max(0, shown.length - 1));
    renderOptions(list, shown, t, (i, how) => (how === 'move' ? select(i) : runAt(i)));
    const count = shown.length;
    status.textContent = count === 0 ? t.empty : fill(count === 1 ? t.one : t.many, { count });
    select(active);
  };
  const select = (i: number) => {
    if (!shown.length) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    active = (i + shown.length) % shown.length;
    for (const option of list.querySelectorAll('[role="option"]'))
      option.setAttribute('aria-selected', String(option.id === optionId(active)));
    input.setAttribute('aria-activedescendant', optionId(active));
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  };
  const runAt = (i: number) => {
    const command = shown[i];
    if (!command) return;
    if (command.label !== t.actions.copyEmail) dialog.close();
    command.run();
  };

  input.addEventListener('input', () => {
    active = 0;
    render();
  });
  input.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step !== undefined) {
      e.preventDefault();
      select(active + step);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runAt(active);
    }
  });
  lightDismissFallback(dialog);

  return {
    // The browser returns focus to what had it before the menu opened.
    open() {
      input.value = '';
      active = 0;
      status.textContent = '';
      render();
      dialog.showModal();
      input.focus();
      void indexReady.then(render);
    },
  };
};
