import type { Page } from '@playwright/test';

/**
 * Stops the page's drawing loops where they stand, before axe reads the page. On CI the 3D scenes
 * render on the CPU (SwiftShader), and a scene redrawing every frame while axe works through the
 * page can starve the tab until it crashes ("Target crashed") or the test times out: CI's run of
 * main after #150 failed that way while the same code passed everywhere else. The canvases keep
 * their last frame, and axe checks the page's words, roles and colours, never the pixels drawn in
 * a canvas, so the result is the same. CSS animations keep running: an entrance stopped mid-fade
 * would read as low contrast. Transitions, though, end at once from here on: the changelog's
 * drawing fades out as its 3D relief fades in (600 ms), and when the relief landed while axe was
 * reading, the half-faded drawing failed contrast on CI (#155). A constructed sheet, which the
 * page's Content Security Policy allows, as the site's own scripts use.
 */
export const holdStill = (page: Page): Promise<void> =>
  page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('*, *::before, *::after { transition: none !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
  });
