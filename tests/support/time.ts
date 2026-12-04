import type { Page } from '@playwright/test';

/**
 * Time in the e2e suites, said by what it waits for. A bare page.waitForTimeout() hides whether the
 * test waits for something to happen (that should be an assertion that retries) or for something
 * NOT to happen (that needs real time). tests/unit/guards.test.ts keeps waitForTimeout in here.
 */

/**
 * A window in which something must not happen: no request, no tip, no movement, no error. The test
 * waits it out on purpose; an assertion after it checks that nothing did.
 */
export const quietFor = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

/** The pointer rests on a link as a visitor's would, long enough to read as intent (prefetch). */
export const dwell = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

/**
 * A canvas animation runs to its end. A 3D scene leaves no DOM signal when it settles, so this is
 * a fixed time: the animation's own length plus a margin for software WebGL.
 */
export const canvasSettles = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

/**
 * Every finite CSS animation and transition on the page has finished. Endless ones (a float, a
 * pulse) never finish, so they don't count.
 */
export const animationsDone = (page: Page): Promise<unknown> =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );

/** The page has stopped scrolling: the site scrolls smoothly, so a scroll lands a few frames later. */
export const scrollSettled = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        let last = Number.NaN;
        const check = () => {
          if (scrollY === last) return done();
          last = scrollY;
          requestAnimationFrame(() => requestAnimationFrame(check));
        };
        check();
      }),
  );
