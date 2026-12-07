/*
 * Runs before first paint, inlined in every page's <head> (BaseLayout.astro, through
 * scripts/inline-script.ts, which erases these comments and joins the lines; the CSP allows it by
 * its hash, scripts/csp-hashes.ts). It can't import anything, so it names what it needs here;
 * tests/unit/csp.test.ts, i18n.test.ts and storage.test.ts keep those names in step with
 * src/config/visual-direction.ts, src/i18n/config.ts and src/config/storage.ts.
 *
 * Block comments only, and a semicolon after every statement: the lines are joined into one.
 */
(() => {
  /* A device that will likely run the 3D scenes (src/lib/scene3d-support.ts's rule, canRun3D,
     short of the WebGL2 context it opens): the changelog shows its relief from the first paint
     instead of swapping its drawing for it. */
  const memory: unknown = Reflect.get(navigator, "deviceMemory");
  const capable = typeof memory === "number" ? memory >= 4 : navigator.hardwareConcurrency >= 4;
  if (window.WebGL2RenderingContext && !matchMedia("(prefers-reduced-motion: reduce)").matches && capable) {
    document.documentElement.setAttribute("data-3d", "");
  }
})();
(() => {
  const root = document.documentElement;
  /* Styles that need JavaScript apply only under html[data-js]. */
  root.setAttribute("data-js", "");
  try {
    /* The identity and theme the visitor picked in the Inspector, if any. */
    const directions = ["basalt-glacier", "washi-asagi", "contour-lines"];
    const direction = localStorage.getItem("pm.direction");
    const theme = localStorage.getItem("pm.theme");
    if (direction && directions.includes(direction)) root.setAttribute("data-direction", direction);
    /* "Choose your paper" is offered until the visitor answers it or picks an identity in the
       Inspector (src/components/site/PaperOffer.astro): set before the first paint, so the home
       page's hero shows the papers or the figure from its first frame. */
    if (localStorage.getItem("pm.paper") === null && direction === null) root.setAttribute("data-paper-offer", "");
    if (theme === "light" || theme === "dark") root.setAttribute("data-theme", theme);
    /* M5: the home page opens in the language the visitor chose with a switch (src/scripts/lang.ts).
       The list is every language but the default. */
    const lang = localStorage.getItem("pm.lang");
    const otherLangs = ["es"];
    if (location.pathname === "/" && lang && otherLangs.includes(lang)) {
      location.replace("/" + lang + location.search + location.hash);
    }
  } catch {
    /* Storage unavailable: keep the server defaults. */
  }
})();
