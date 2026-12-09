import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CANONICAL_ORIGIN } from '../../worker/canonical';

// The site's contact address is on the site's own domain (forwarded by Cloudflare Email Routing),
// so the personal inbox behind it never appears on a page.
test('the contact address is on the site domain', () => {
  const profile = JSON.parse(readFileSync('src/content/profile.json', 'utf8'));
  expect(profile.owner.contact.email).toBe(`info@${new URL(CANONICAL_ORIGIN).hostname}`);
});
