/// <reference types="vitest/config" />
// getViteConfig lets unit tests render .astro components with Astro's container API.
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // `pnpm test:coverage`: which of the logic the unit tests reach (a report, not a gate). Browser
    // scripts and 3D scenes are covered end to end instead (tests/e2e), so they're left out here.
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'src/i18n/**/*.ts', 'src/config/**/*.ts', 'scripts/**/*.ts'],
      reporter: ['text-summary', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
