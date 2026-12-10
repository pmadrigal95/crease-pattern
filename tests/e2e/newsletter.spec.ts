import { expect, test } from '@playwright/test';
import site from '../../site.config';
import { expectNoAxeViolations } from '../support/axe';

// Precrease by email on the site (ADR 0010): the page each step lands on, and the sheet on the
// subscribe page. The Worker isn't running under `astro preview`, so the sheet's requests are
// answered here; the Worker's own answers are covered by tests/unit/newsletter.test.ts.

const steps = [
  { path: '/precrease/subscribe/check', heading: 'Check your inbox' },
  { path: '/precrease/subscribe/confirmed', heading: "You're subscribed" },
  { path: '/precrease/subscribe/expired', heading: 'This link has expired' },
  { path: '/precrease/subscribe/switch', heading: 'Get Precrease in English?' },
  { path: '/precrease/subscribe/switched', heading: 'Precrease now comes in English' },
  { path: '/precrease/subscribe/leave', heading: 'Stop the emails?' },
  { path: '/precrease/subscribe/left', heading: "You've unsubscribed" },
  { path: '/es/precrease/subscribe/check', heading: 'Revisa tu correo' },
  { path: '/es/precrease/subscribe/confirmed', heading: 'Listo, te suscribiste' },
  { path: '/es/precrease/subscribe/expired', heading: 'Este enlace venció' },
  { path: '/es/precrease/subscribe/switch', heading: '¿Recibir Precrease en español?' },
  { path: '/es/precrease/subscribe/switched', heading: 'Listo, ahora te llega en español' },
  { path: '/es/precrease/subscribe/leave', heading: '¿Dejar de recibir los correos?' },
  { path: '/es/precrease/subscribe/left', heading: 'Te diste de baja' },
];

for (const { path, heading } of steps) {
  test(`${path} says where the reader is, stays out of search, and passes axe`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
    await expectNoAxeViolations(page);
  });
}

test('"Stop the emails?" takes the token from the link into its form, and out of the address bar', async ({
  page,
}) => {
  await page.goto('/es/precrease/subscribe/leave?token=abc123&lang=es');
  const button = page.getByRole('button', { name: 'Darme de baja y borrar mi dirección' });
  await expect(button).toBeEnabled();
  await expect(page.locator('[data-ask="leave"] input[name="token"]')).toHaveValue('abc123');
  await expect(page).toHaveURL(/\/es\/precrease\/subscribe\/leave\?lang=es$/);
  expect(await page.locator('[data-ask="leave"]').getAttribute('action')).toBe('/api/unsubscribe?lang=es');
});

test('"Get Precrease in Spanish?" takes the token the same way, and posts it to switch', async ({ page }) => {
  await page.goto('/es/precrease/subscribe/switch?token=abc123&lang=es');
  await expect(page.getByRole('button', { name: 'Cambiar a español' })).toBeEnabled();
  await expect(page.locator('[data-ask="switch"] input[name="token"]')).toHaveValue('abc123');
  await expect(page).toHaveURL(/\/es\/precrease\/subscribe\/switch\?lang=es$/);
  expect(await page.locator('[data-ask="switch"]').getAttribute('action')).toBe('/api/language?lang=es');
});

test('"Stop the emails?" without a token has nothing to send', async ({ page }) => {
  await page.goto('/precrease/subscribe/leave');
  await expect(page.getByRole('button', { name: 'Unsubscribe and delete my address' })).toBeDisabled();
});

test.describe('the sheet', () => {
  test.skip(!site.newsletter.open, 'The sheet is shown once newsletter.open is set (site.config.ts).');

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('sends the address and its language, then says to check the inbox, focused', async ({ page }) => {
    let sent = '';
    await page.route('**/api/subscribe', async (route) => {
      sent = route.request().postData() ?? '';
      await route.fulfill({ status: 202, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/es/precrease/subscribe');
    const sheet = page.locator('[data-newsletter]');
    await sheet.getByRole('textbox', { name: 'Tu correo' }).fill('ana@example.com');
    await sheet.getByRole('button', { name: 'Recibir el próximo' }).click();
    const done = page.getByRole('heading', { name: 'Revisa tu correo' });
    await expect(done).toBeVisible();
    await expect(page.locator('.newsletter .sent')).toBeFocused();
    await expect(page.getByText('Te llega un enlace a ana@example.com.')).toBeVisible();
    expect(new URLSearchParams(sent).get('email')).toBe('ana@example.com');
    expect(new URLSearchParams(sent).get('lang')).toBe('es');
    expect(new URLSearchParams(sent).get('website')).toBe('');
    await expectNoAxeViolations(page);
  });

  test('says what went wrong and lets the reader try again', async ({ page }) => {
    const answers = [400, 429];
    await page.route('**/api/subscribe', (route) =>
      route.fulfill({ status: answers.shift() ?? 500, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/precrease/subscribe');
    const sheet = page.locator('[data-newsletter]');
    await sheet.getByRole('textbox', { name: 'Your email' }).fill('ana@example.com');
    const send = sheet.getByRole('button', { name: 'Send me the next one' });
    const status = sheet.getByRole('status');
    await send.click();
    await expect(status).toHaveText(/doesn't look complete/);
    const field = sheet.getByRole('textbox', { name: 'Your email' });
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toBeFocused();
    await send.click();
    await expect(status).toHaveText(/Too many tries/);
    await send.click();
    await expect(status).toHaveText(/didn't go through/);
    await expect(send).toBeEnabled();
  });

  test('passes axe at rest, in the subscribe page', async ({ page }) => {
    await page.goto('/precrease/subscribe');
    await expect(page.getByRole('heading', { name: 'Precrease, in your inbox' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('while the newsletter is closed', () => {
  test.skip(site.newsletter.open, 'Only while newsletter.open is false.');

  test('the subscribe page offers RSS and says email is coming', async ({ page }) => {
    await page.goto('/precrease/subscribe');
    await expect(page.locator('[data-newsletter]')).toHaveCount(0);
    await expect(page.getByText('Prefer email?')).toBeVisible();
  });
});
