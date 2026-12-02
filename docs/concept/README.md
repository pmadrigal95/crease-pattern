# Concept: inspector, identities and origami

What the current concept of the site is made of. It lives with the rest of the code on
`development` and `main` ([ADR 0008](../decisions/0008-one-integration-branch.md)).

## Thesis

> The interface is the folded figure. The architecture is the crease pattern.

The site proves its own quality. Visitors can open an Inspector that reveals the page's layers,
tokens, accessibility outline and live performance metrics, and every page is drawn from origami:
figures, creases, paper.

## Pieces

| Piece             | Description                                                                                                                                                                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inspector         | `Shift`+`I`, the masthead button or the hero's figure open it. The page separates into layers; a panel shows layers, tokens, the lowest text contrast per layer, live metrics and the accessibility outline. Keyboard: arrows move, Enter pins, Esc closes                   |
| Identity switcher | Public part of the Inspector: the same components in three identities, light and dark, with a token diff                                                                                                                                                                     |
| Origami figures   | One figure per identity: the crane (Washi & asagi), the arctic fox (Basalt & glacier), the blue morpho by day and the red-eyed tree frog by night (Contour lines). Flat SVG everywhere; folded for real in Three.js in the hero while inspecting, on devices that can run it |
| Identity scenes   | Behind the 3D figure, one scene per identity, built only when the identity is first shown                                                                                                                                                                                    |
| Pointer ink       | A small WebGL 2 fluid in the identity's colours follows the pointer behind the hero's figure; off for reduced motion, touch and while inspecting                                                                                                                             |
| Paper material    | The paper objects (notes, title blocks, cards, the ticket, the postcard) carry the identity's paper: washi fibre, a printed map's grain, or none for stone (`src/styles/materials.css`)                                                                                      |
| Work              | Case studies as plates, and a Sonobe star that assembles from one unit (SVG, and Three.js where a device can run it)                                                                                                                                                         |
| Career changelog  | The career told as releases, over a map of the places; on a wide screen the places rise as cut-paper topographic models                                                                                                                                                      |
| Precrease         | The blog, placed by its topic tree: a topic map, per-topic feeds, scheduled posts, reader counts and comments on request                                                                                                                                                     |
| Essays            | Interactive posts. _When threads pay off_ runs a puzzle solver with real threads in the browser (C → WebAssembly), with Amdahl and Gustafson demos; _One unit, thirty shapes_ folds the Sonobe unit to explain components                                                    |
| ⌘K                | One command menu on every page: pages, sections, posts and a few actions                                                                                                                                                                                                     |

## Prototype

[`prototype-v2.html`](prototype-v2.html) is the reviewed visual prototype the concept started from
(single file, no build). The site has moved past it; it stays as the record of where the concept
began.

## Rules carried from the design review

- Shortcut is `Shift`+`I` (WCAG 2.1.4); every animation has a pause or a reduced-motion path.
- Accent colors split into UI and text variants so text always passes 4.5:1.
- Inspector metadata is derived at build time, never written by hand.
- Copy leads with competence and verifiable claims; no invented metrics.
