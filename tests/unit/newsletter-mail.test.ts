import { describe, expect, test } from 'vitest';
import { MAIL_FROM, confirmationEmail, resendMailer } from '../../worker/mail';

// The confirmation email (worker/mail.ts): what Resend is asked to send, in each language, and
// what happens when Resend says no. No network: fetch is replaced by a recorder.

const CONFIRM = 'https://pablomadrigal.dev/api/confirm?token=abc&lang=es';

describe('the confirmation email', () => {
  test('comes from the Precrease address, to the reader only, in their language', () => {
    const email = confirmationEmail({ to: 'ana@example.com', lang: 'es', confirmUrl: CONFIRM });
    expect(email.from).toBe(MAIL_FROM);
    expect(email.from).toContain('@mail.pablomadrigal.dev');
    expect(email.to).toEqual(['ana@example.com']);
    expect(email.subject).toBe('Confirma tu suscripción a Precrease');
    expect(email.text).toContain(CONFIRM);
    expect(email.html).toContain('lang="es"');
  });

  test('says the same in English', () => {
    const email = confirmationEmail({ to: 'ana@example.com', lang: 'en', confirmUrl: CONFIRM });
    expect(email.subject).toBe('Confirm your Precrease subscription');
    expect(email.text).toMatch(/^Hi,/);
    expect(email.html).toContain('Confirm my subscription');
  });

  test('escapes the link in the HTML and leaves no placeholder behind', () => {
    const email = confirmationEmail({ to: 'ana@example.com', lang: 'en', confirmUrl: CONFIRM });
    expect(email.html).toContain('token=abc&amp;lang=es');
    expect(email.html).not.toContain('token=abc&lang');
    expect(`${email.text}${email.html}`).not.toMatch(/\{\w+\}/);
  });
});

describe('sending through Resend', () => {
  test('posts one email with the key as a bearer token', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const send = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response('{"id":"1"}', { status: 200 });
    }) as typeof fetch;
    await resendMailer('re_test', send).sendConfirmation({
      to: 'ana@example.com',
      lang: 'en',
      confirmUrl: CONFIRM,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.resend.com/emails');
    expect(new Headers(calls[0]?.init.headers).get('Authorization')).toBe('Bearer re_test');
    expect(JSON.parse(String(calls[0]?.init.body)).to).toEqual(['ana@example.com']);
  });

  test('throws when Resend refuses, so the subscription keeps nothing', async () => {
    const send = (async () => new Response('{}', { status: 422 })) as typeof fetch;
    await expect(
      resendMailer('re_test', send).sendConfirmation({
        to: 'ana@example.com',
        lang: 'en',
        confirmUrl: CONFIRM,
      }),
    ).rejects.toThrow('422');
  });
});
