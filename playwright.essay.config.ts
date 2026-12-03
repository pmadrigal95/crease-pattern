import { defineConfig, devices } from '@playwright/test';
import { tipSeen } from './tests/support/tip-seen';

// End-to-end tests for interactive essays and page transitions (tests/essay). They need two things the main suite's
// server lacks: drafts (a preview build, PRECREASE_PREVIEW=1) and public/_headers applied, so the
// page is cross-origin isolated and real Web Workers share memory (scripts/serve-dist.ts).
// The build replaces dist/ with the preview one, so CI runs this after Lighthouse.
// ESSAY_PORT lets a run use a port of its own when another checkout's essay server holds 4410.
const port = Number(process.env.ESSAY_PORT ?? 4410);
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'tests/essay',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: origin, storageState: tipSeen(origin) },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // npm, not pnpm, as in playwright.config.ts.
    command: `npm run build && node scripts/serve-dist.ts ${port}`,
    env: { PRECREASE_PREVIEW: '1' },
    url: origin,
    // Never reuse: a dev server on the same port would answer instead, without production's CSP.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
