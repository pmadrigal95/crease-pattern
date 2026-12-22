# Engineering

How code is written in this repository. This file states the rules; lint rules and guard tests
enforce the ones a machine can check. If a rule here and the code disagree, fix one of them in the
same pull request.

## Principles

- **Complexity is the cost.** Every change is judged by whether the system gets easier or harder to
  understand. A module earns its place by hiding more than its interface costs to learn.
- **Deep modules, simple interfaces.** `getPosts()` hides collection loading, draft rules and number
  checks behind one call. Prefer one well-named function over a family of small ones that each leak
  a detail.
- **One place per decision.** How a date reads, what a Crease is called, which color is the accent:
  each lives in exactly one module or token, and everything else asks it.
- **The platform first.** HTML, CSS and browser APIs before JavaScript; small JavaScript before a
  framework. Vue runs only in the Inspector.
- **Strategic, not tactical.** Leave every file you touch a little clearer. Refactoring is part of
  the feature, not a separate project.
- **Clean room.** Names, structure and patterns are this repository's own (see
  [ADR 0002](docs/decisions/0002-clean-room.md)).

### SOLID, translated to this stack

| Principle             | Here it means                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single responsibility | A module answers one question: `format.ts` how values read, `precrease-tree.ts` how topics nest, `thumbnail.ts` how a post's pattern is drawn.                   |
| Open/closed           | New cases are data, not branches: a topic, a format or an identity is added in `src/config` or `tokens/`, and no component changes.                              |
| Liskov                | A component accepts every value its props type allows. No prop that "only works" with some inputs.                                                               |
| Interface segregation | Props ask for what the component uses. `PostThumb` takes a slug and a format, not a whole post.                                                                  |
| Dependency inversion  | Layers depend inward (below). Pure logic in `lib` never imports markup; browser scripts get server data through `data-*` attributes, not by reaching into pages. |

## Layers

```
src/config      data the site is made of: topics, formats, identities      (imports nothing from src)
src/i18n        languages, dictionaries, routes, fill()                      (imports config)
src/lib         pure logic and browser helpers, unit-tested                  (imports config, i18n)
src/components  Astro components, one job each                                (imports lib, config)
src/layouts     page shells                                                   (imports components, lib)
src/pages       routes: fetch, compose, nothing clever                        (imports everything above)
```

ESLint enforces the direction (`eslint.config.ts`, `no-restricted-imports`), `src/i18n` included. Content (`src/content`)
and tokens (`tokens/`) are data, read through `lib` and generated CSS.

Posts and pages in MDX import components from `@/components/…` (`@/` is `src/`, in `tsconfig.json`), so
the line is the same in every language's folder. Code in `src` keeps relative imports: Node runs the
build scripts directly, and it doesn't read that alias.

## Naming

- Files say what they hold: `PostCard.astro`, `precrease-tree.ts`, `format.ts`. Components are
  PascalCase, modules kebab-case.
- A component's `data-inspect` id equals its file name; a page section's is `page#section`
  (the Inspector's manifest depends on it).
- Constants that enumerate are const objects with descriptive values (`VisualDirection.ContourLines
= 'contour-lines'`), never `a`/`b`/`c` or numeric enums.
- Functions are verbs or the noun they return: `getPosts`, `formatDate`, `creaseNumber`.

## TypeScript

- Strictest settings, including `exactOptionalPropertyTypes`: an optional prop that may receive
  `undefined` says so (`image?: string | undefined`).
- ES modules, `const` by default, no classes unless something has a lifecycle (the Inspector).
- `satisfies` to check a literal against a type without widening it.
- Validate at the edges (content schemas with Zod, the dictionaries on import), then trust the types.

### Functions

Functions are arrow functions bound to a `const`: `const name = (…) => …`, never
`function name() {}`, and callbacks are arrows too. A `const` exists only from its line on, so a
file reads top to bottom: define a helper before the code that runs it. ESLint enforces it
(`func-style`, `prefer-arrow-callback` and a `no-restricted-syntax` rule in eslint.config.ts). The
language's own exceptions stay: generators (`const files = function* () {}`), class and object
methods, and the few functions that need their own `this` (patching a prototype in a test).

## Text, copy and formatting

- Languages are declared once, in `src/i18n/config.ts`. Routes, `<html lang>`, hreflang, date and
  number formats, the language switch and the dictionaries' checks all derive from it.
- Every word the site shows lives in `src/i18n/locales/<lang>/`: `ui.json` (interface copy),
  `career.json`, `profile.json` and `taxonomy.json`. Facts that don't change with the language
  (dates, map positions, stacks, the topic tree) live once, in `src/content` and `src/config`.
  `src/i18n/dictionary.ts` loads them and fails the build if a language misses a key, a list item
  or a placeholder, or has an empty string.
- Prose pages are MDX, one folder per language: `src/content/pages/<lang>/<id>.mdx`.
- Pages are never copied per language: one `.astro` file under `src/pages/[...locale]/` builds
  every language. Browser scripts get their strings from the page (data attributes), never from
  the dictionaries.
- Sentences are never concatenated: dynamic values go through `fill()` (`src/i18n/template.ts`, the one place to import it from).
- Adding a language: an entry in `src/i18n/config.ts`, a `locales/<lang>/` folder, its MDX pages,
  and the code in `src/scripts/restore-identity.ts`; the tests list anything missing.
- Values become text only in `src/lib/format.ts`: `formatDate`, `formatOwnerTime`, `formatMonth`,
  `formatRange`, `formatNumber`, `formatDecimal`, `formatScore`, `formatList`, `formatCount`,
  `padNumber`, and the measures `formatMs`, `formatMsPrecise`, `formatKb`, `formatPx`, `formatBox`
  and `formatSpeedup`. `creaseNumber` (in `lib/precrease.ts`) builds on it. Guard tests fail if any
  other file calls `Intl`, pads a number, or writes a unit after a number by hand. Browser scripts
  pass the page's language (`langOf(document.documentElement.lang)`), so a number that changes on
  the page reads like the ones the server wrote.
- Format when showing a value, never to store, sort or compare it. Dates are calendar days at UTC
  midnight.

## Voice

Everything the site says, from a button to a post, uses the same voice: calm, warm and senior. Facts come
without adjectives, achievements read as context, learning is treated as ordinary, and the reader is invited
rather than told. Claims stay within what is measured. New copy goes through the `ux-writing` and `humanizer`
skills before it ships; AGENTS.md says the same to coding agents.

## Components

- Astro by default, zero JavaScript by default.
- One job per component, props typed with an `interface Props`, a short header comment saying what
  it is and anything surprising about it.
- Accessibility is part of the component: semantic elements first, ARIA only to fill gaps, no
  interactive element inside another (axe's `nested-interactive`).
- Links to other sites are written as plain `<a href>`: every rendered page passes through
  `src/middleware.ts`, which opens them in a new tab with `rel="noopener noreferrer"` and a hidden
  "opens in a new tab" note in the page's language (`src/lib/external-links.ts`). Don't add
  `target` by hand; the site's own links keep the same tab.

### Size limits

ESLint enforces them on every change (eslint.config.ts): a file stays under 400 lines, a function
under 100, a block under 5 levels deep, a function under 12 branches and 5 parameters. Past a
limit, split by job: a component into the parts a reader would name (PostReaders: ShareSheet,
PostComments, FoldToFigure), a function into the steps it already narrates in comments. Don't
raise the number.

## Browser scripts

- Progressive enhancement: the page works without JavaScript; an element that only works with it
  starts `hidden` and the script reveals it.
- Server data reaches a script as JSON in a `data-*` attribute. No inline scripts: the CSP allows
  only hashed ones. A component's own script parses the attribute its markup wrote
  (`JSON.parse(root.dataset.strings ?? '{}')`); modules in `src/lib` read one with
  `readJsonData()` (`src/lib/dom.ts`). Moving the essay demos to the helper was measured
  (2026-12-02): it became a shared chunk that put the Threads post at 45.9 of its 46 KB.
- Scripts that run on every page (the masthead, analytics, the About portrait) stay
  self-contained: with no imports Astro inlines a small script, and a helper shared between two
  scripts becomes its own chunk, requested after them. Three such 400-byte chunks pushed About's
  LCP over its budget. Shared helpers (`src/lib/keyboard.ts`, `template.ts`, `dom.ts`) are for
  scripts that load on their own page or on demand, such as Precrease search. There is no client
  framework outside the Inspector.
- Heavy code loads on first use (`import()` on focus or click), never on page load.

## CSS

- Values come from tokens (`tokens/*.json` → `src/styles/tokens.css`): colors, sizes, spaces,
  radii, strokes, motion, and composite type styles such as `font: var(--type-caption)`. A raw
  number in CSS is either a one-off geometry value or a missing token.
- Global CSS sits in cascade layers, `reset → base → shared → utilities`; component styles are
  unlayered and always win (`src/styles/base.css`).
- Component styles are scoped; `:global()` only for content the component renders but doesn't own
  (MDX, nodes built by a script).
- No `style` attributes: the CSP forbids them. Dynamic values go through custom properties set from
  script (`el.style.setProperty`) or SVG presentation attributes.
- A colour that changes with the theme is one `light-dark()` declaration, which follows the
  `color-scheme` the theme's tokens set, instead of a rule for `[data-theme='dark']` and another for
  `prefers-color-scheme: dark`. The selector pair stays for what isn't a colour (a mask, `display`)
  and for the tokens themselves (`tokens.css`): the origami sprite reads those inside an external `<use>`, and there WebKit resolves `light-dark()` against the wrong scheme (on a dark system with no theme chosen it drew the paper dark; `tests/e2e/sprite.webkit.spec.ts`).
- Motion uses tokens, respects `prefers-reduced-motion`, and never animates layout properties.
- A paper object (a note, a title block, a card) declares `background-image: var(--material)` and
  `background-size: var(--material-size)`; which paper each identity and theme gets, if any, is
  decided once in `src/styles/materials.css`. The page itself never carries a texture.
- Scroll-driven animations set `animation-timeline` where the minifier can't fold it into the
  `animation` shorthand (a separate rule, or the timeline through a custom property): browsers reject
  a shorthand that carries a timeline, and the whole declaration is lost.
- The origami sprite (`/origami.svg`, `src/lib/origami/sprite.ts`) never mixes a colour that is
  itself a `color-mix()`: Safari draws that black inside an external `<use>`. A mix the sprite needs
  is done at build time in OKLab (`scripts/oklab.ts`); `tests/unit/sprite-colors.test.ts` checks it.
- Layout inside a component adapts to its container (container queries) where the component can
  sit in columns of different widths.

## Platform features in use

- Cross-document View Transitions for the page fold (`base.css`).
- Speculation Rules (`public/speculation-rules.json`, sent as a header) prefetch a page when the
  pointer rests on its link. Prefetch only, never prerender, so no script runs ahead of a visit.
- Precrease search keeps its own panel instead of the Popover API: the panel belongs to a search
  field that keeps focus while typing, and a popover's light dismiss would close it on every click
  in the field. Revisit when anchor positioning and `popover="hint"` are in every engine.

## Tests

| Kind       | Where                       | What it proves                                                                                                                                                                    |
| ---------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit       | `tests/unit`                | `lib` logic, content schemas, token contrast                                                                                                                                      |
| Guards     | `tests/unit/guards.test.ts` | Rules that break one file at a time: formatting outside `format.ts`, debug code, shadows mixed from ink, scroll timelines outside a variable, paper tiles outside `materials.css` |
| E2E        | `tests/e2e`                 | axe in every identity and theme (and on every post), privacy, the Inspector, layouts at real device sizes                                                                         |
| Visual     | `tests/visual` (local)      | A refactor changes nothing visible: `pnpm test:visual -- --update-snapshots` before, compare after                                                                                |
| Essays     | `tests/essay`               | The essays and page transitions, served as Cloudflare serves them (cross-origin isolation, real threads)                                                                          |
| Budgets    | `scripts/check-*.ts`        | JavaScript and file sizes                                                                                                                                                         |
| Coverage   | `pnpm test:coverage`        | Which logic the unit tests reach (`coverage/`): a report for deciding what to test next, not a gate                                                                               |
| Lighthouse | `lighthouserc*.json`        | Performance, accessibility, best practices and SEO scores, LCP, CLS, TBT and initial JavaScript                                                                                   |

A guard's header comment says what went wrong without it. A new exception names its reason.

## Before every push

```bash
pnpm format:check && pnpm lint && pnpm check && pnpm test
pnpm build && pnpm check:sizes && pnpm check:budgets
pnpm test:e2e && pnpm test:e2e:essay   # local too: CI is not the first place a failure should show up
pnpm lighthouse   # a single slow run can fail TBT on a busy machine: re-run before suspecting the change
```

Commits use conventional prefixes (`feat:`, `fix:`, `docs:`, `ci:`, `chore:`, `refactor:`).
