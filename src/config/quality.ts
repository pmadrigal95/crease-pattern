/**
 * The site's quality bar, as data. The accessibility suite audits these pages in these themes,
 * the budget script enforces these limits, and the home page's "This site, measured" reads the
 * same values, so what the site claims and what CI enforces can't drift apart.
 *
 * Dependency-free on purpose: Node scripts import this file directly (type stripping).
 */
export const auditedPages = [
  '/',
  '/work',
  '/work/buo',
  '/work/crease-pattern',
  '/changelog',
  '/about',
  '/colophon',
  '/privacy',
  '/precrease',
  '/precrease/map',
  '/precrease/the-work-before-the-shape',
  '/precrease/topics/frontend',
  '/precrease/subscribe',
  '/this-page-does-not-exist',
] as const;

export const themes = ['light', 'dark'] as const;

/** JavaScript budgets in KB, Brotli (decision 44). */
export const jsBudgetKb = {
  /** Every script an HTML page references directly. */
  page: 15,
  /**
   * What those scripts can import later: today the Inspector. Raised from 32 to 34 KB (Pablo,
   * 2026-11-25) when the pointer effect control, the refolding logo's link and the walkthrough's
   * entry joined the panel, leaving it at 31.9 of 32; Vue alone is about 23 KB of it. Raised to
   * 35 KB (2026-12-07) when Vue 3.5.47 left it at 34.1 of 34, with no change of ours.
   */
  onDemand: 35,
  /**
   * The Inspector's manifest (src/generated/inspector.json), fetched when the panel opens. It grows
   * with every inspectable part, so it lives outside the panel's code with a budget of its own:
   * 2.2 KB when this was set (Pablo, 2026-11-13, amending decision 44).
   */
  inspectorData: 4,
  /**
   * The Inspector's styles (src/components/inspector/inspector.css), fetched when the panel opens.
   * Moved out of the on-demand JavaScript for the panel's identity redesign (M4.6), which left
   * onDemand at 31.5 of 32 KB; 2.1 KB when it moved.
   */
  inspectorStyles: 6,
  /**
   * The command menu (src/components/site/command-menu.ts, M4.7), loaded on any page the first
   * time a visitor opens it: matching, actions, the dialog and its styles.
   */
  commandMenu: 8,
  /**
   * The Inspector's folded views (src/components/inspector/fold.ts, M4.8): the page folded like a
   * Miura-ori, its gestures and its crease pattern, loaded the first time a visitor picks Fold or
   * Pattern. 4.9 KB when it joined.
   */
  inspectorViews: 8,
  /** Its index of pages, sections and posts (/commands.json), fetched when the menu opens. */
  commandData: 6,
  /**
   * The Work section's Sonobe animator (src/components/site/work-model.ts), loaded on the home
   * page as the section approaches: the star's geometry, its two inputs and the SVG renderer.
   */
  workModel: 8,
  /**
   * The 3D scenes, the hero's fox, the Work star and the changelog's relief, which share one
   * three.js. They load only on a device that can run them (src/lib/scene3d-support.ts). Set at 180 KB in
   * the M4 plan; about 100 KB at M4.1. Their loader (hero3d.ts and its device check) counts here
   * too since 2026-11-20; it used to be measured with the Inspector's onDemand.
   */
  scene3d: 180,
  /**
   * The hero's pointer effects (src/components/site/pointer-*.ts, decision 8f revisited), loaded on
   * the home page at the first real move of a mouse over the hero: the surface and the ink, counted
   * together though a visitor downloads one at a time.
   */
  heroPointer: 10,
  /**
   * The walkthrough (src/components/site/walkthrough.ts), loaded when a visitor starts it from the
   * Inspector or the command menu, or resumes it on the next page.
   */
  walkthrough: 6,
  /**
   * The home page's first-visit scene, "Choose your paper" (src/components/site/paper-scene.ts,
   * doc 48), loaded only for a first visit: the sheets, the mentor's box and the choice. Its 3D
   * folding (paper3d.ts) counts with the other 3D scenes.
   */
  paperScene: 6,
  /**
   * The coach marks' styles (src/components/site/coachmark.css), fetched with the first walkthrough
   * stop or first-visit tip: kept out of the pages' HTML, where an import would put them.
   */
  coachmarkStyles: 2,
  /**
   * The 3D scenes' data, fetched with the scene: height grids from Copernicus GLO-30
   * (src/assets/scenes/*-dem.bin), the Irazú's (28.5 KB, shared by the hero and /changelog) and
   * base camp's, the Poás' and the Turrialba's for /changelog (35 KB together) since 2026-11-26.
   * The M4 plan capped it at 150 KB.
   */
  sceneData: 150,
  /**
   * Pablo's 2022 solver compiled to WebAssembly (public/wasm/solver-2022, M7), fetched in Crease
   * No. 002 when a reader runs it: the larger of its two builds, module and glue together. The
   * pthreads build was 34.5 KB when it joined.
   */
  solver2022: 40,
  /**
   * Everything one Precrease post can run, Web Workers included, checked for every post in the
   * build (drafts only exist in preview builds). Set at 45 KB for Crease No. 002, the heaviest
   * (42 KB); widened from interactive essays to every post when No. 003 brought its own demos.
   * It includes the Inspector every page can open (about 32 KB), so a post's own share is the rest.
   * Raised from 45 to 46 KB with onDemand (2026-11-25), so the Inspector's growth doesn't eat it.
   * Raised from 46 to 47 KB (Pablo, 2026-12-02) with the clean-code refactor: the Inspector's
   * shared theme rule and its composables took the Threads essay to 46.0 of 46.
   * Raised from 47 to 48 KB (Pablo, 2026-12-09) when the newsletter sheet closed every post:
   * its script (0.6 KB) took the Threads essay to 47.5 of 47.
   */
  post: 48,
} as const;
