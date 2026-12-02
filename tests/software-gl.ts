import { test as base } from '@playwright/test';

/**
 * The specs that render WebGL on the CPU (SwiftShader), in the software-gl project
 * (playwright.config.ts). Each one gets a browser of its own: Chrome's GPU process is shared by
 * every page of a browser, and after another spec's scenes it could freeze a new page for a minute
 * (no request, no frame) on a busy 4-CPU machine, long past any wait in the tests. A worker option
 * that differs per spec keeps Playwright from reusing a worker, and so a browser, across specs;
 * the project's single worker still runs them one at a time.
 */
export const test = base.extend<object, { softwareGlSpec: string }>({
  softwareGlSpec: ['', { scope: 'worker', option: true }],
});
export { expect } from '@playwright/test';

/** CI has no GPU: SwiftShader gives the browser a software WebGL 2. */
export const softwareGl = (spec: string) => ({
  softwareGlSpec: spec,
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});
