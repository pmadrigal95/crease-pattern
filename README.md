# crease-pattern

> The interface is the folded figure. The architecture is the crease pattern.

The personal site of **Pablo Madrigal**, Lead Frontend Architect. It's built as an inspectable
design system: press `Shift`+`I` on any page to open the Inspector and see the page's layers,
tokens, accessibility outline and live performance metrics. What the site says about its own
quality is measured in your browser, not written in a bio.

The same components render in three visual identities, each in light and dark, and each with
its own origami figure and paper:

| Identity         | Figure                                          | Paper                            |
| ---------------- | ----------------------------------------------- | -------------------------------- |
| `washi-asagi`    | Crane                                           | Washi fibre on the paper objects |
| `basalt-glacier` | Arctic fox                                      | None: stone stays smooth         |
| `contour-lines`  | Blue morpho by day, red-eyed tree frog by night | The fine grain of a printed map  |

## What's here

- **Home, work and career.** Case studies, a career changelog told as releases, and an About page.
- **Precrease.** A blog placed by its topic tree: a topic map, per-topic feeds, scheduled posts,
  interactive essays (one runs a C solver with real threads through WebAssembly), public reader
  counts and comments on request.
- **Two languages.** English at `/`, Spanish at `/es/`, from one set of pages and two dictionaries.
- **The Inspector.** Layers, tokens, contrast, metrics, the identity switcher, and the hero's figure
  folded in 3D on devices that can run it.
- **⌘K.** One command menu on every page: pages, sections, posts and a few actions.
- **Colophon and privacy.** How the site is made and measured, and what it does and doesn't keep.

## Stack

| Piece         | Choice                                                        | Why                                                                                           |
| ------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Site          | [Astro](https://astro.build), static output, MDX              | Pages ship as HTML and CSS, with no framework JavaScript                                      |
| Islands       | Vue 3 + TypeScript (strict)                                   | Only the Inspector hydrates                                                                   |
| 3D            | Three.js, loaded on demand                                    | The hero figure, the Work star and the changelog relief load only where a device can run them |
| Threads essay | C → WebAssembly (Emscripten, pthreads)                        | Real threads running in the browser                                                           |
| Tokens        | DTCG JSON → `scripts/build-tokens.ts` → CSS custom properties | One source of truth, shown live in the Inspector                                              |
| Search        | Pagefind                                                      | Full-text search over Precrease, built with the site                                          |
| Hosting       | Cloudflare Workers (static assets)                            | Per-route headers and a global CDN                                                            |
| Reader counts | A Worker on `/api/*` with D1                                  | Totals per post only: no visitors, sessions or IP addresses kept                              |

## Getting started

Requires Node 24 (see `.node-version`) and pnpm via Corepack.

```bash
corepack enable
pnpm install
pnpm dev          # http://localhost:4321
```

## Quality gates

Everything below runs in CI on every push and pull request, except the visual comparison, which
runs locally.

```bash
pnpm format:check    # Prettier
pnpm lint            # ESLint (TypeScript, Astro, Vue, jsx-a11y strict), size limits included
pnpm check           # astro check (types)
pnpm test            # unit tests, guards, WCAG AA contrast for 3 identities × 2 themes
pnpm check:sizes     # file size limits
pnpm check:budgets   # JavaScript budgets per page and per loaded-on-demand chunk
pnpm test:e2e        # axe in every identity and theme, layouts at real device sizes, behaviour
pnpm test:e2e:essay  # essays and page transitions, served with cross-origin isolation
pnpm lighthouse      # performance ≥ 0.95; accessibility, best practices and SEO at 1;
                     # LCP < 1.85 s, CLS < 0.05, TBT < 150 ms, initial JS < 15 KB
pnpm test:visual     # local: a refactor changes nothing visible
```

## Engineering

How code is written here (layers, naming, formatting, CSS, tests) is in
[ENGINEERING.md](ENGINEERING.md). AI coding agents start at [AGENTS.md](AGENTS.md).

## Branches

| Branch        | Purpose                                                                               |
| ------------- | ------------------------------------------------------------------------------------- |
| `main`        | What deploys to production, on every merge and once a day for scheduled posts         |
| `development` | Integration. Every pull request targets it; a release pull request takes it to `main` |

See [ADR 0008](docs/decisions/0008-one-integration-branch.md).

## Decisions

Architecture decisions are recorded in [`docs/decisions`](docs/decisions).

## License

Code is MIT. Writing is CC BY-NC-ND 4.0. The visual identity and media are reserved. See [LICENSE.md](LICENSE.md).
