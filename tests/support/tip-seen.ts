/**
 * Browser state for the e2e suites: a returning visitor, who has seen the first-visit tip
 * (src/components/site/first-tip.ts) and answered "Choose your paper" (PaperOffer.astro), so
 * neither stands where other tests look. tests/e2e/first-tip.spec.ts, paper-scene.spec.ts and
 * first-visit-order.spec.ts start from an empty state to test them.
 */
export const tipSeen = (origin: string) => ({
  cookies: [],
  origins: [
    {
      origin,
      localStorage: [
        { name: 'pm.tips', value: '1' },
        { name: 'pm.paper', value: 'skipped' },
      ],
    },
  ],
});
