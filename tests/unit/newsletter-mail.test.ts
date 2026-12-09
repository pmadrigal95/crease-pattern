import { describe, expect, test } from 'vitest';
import { MAIL_FROM, confirmationRequest, resendMailer } from '../../worker/mail';

// Sending through Resend (worker/mail.ts): what Resend is asked to send, and what happens when it
// says no. No network: fetch is replaced by a recorder. The messages: newsletter-email.test.ts.

const CONFIRM = 'https://pablomadrigal.dev/api/confirm?token=abc&lang=es';
const message = { to: 'ana@example.com', lang: 'es' as const, confirmUrl: CONFIRM };

describe('sending through Resend', () => {
  test('sends from the Precrease address to the reader only', () => {
    const request = confirmationRequest(message);
    expect(request.from).toBe(MAIL_FROM);
    expect(request.from).toContain('@mail.pablomadrigal.dev');
    expect(request.to).toEqual(['ana@example.com']);
    expect(request.subject).toBe('Confirma tu suscripción a Precrease');
  });

  test('posts one email with the key as a bearer token', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const send = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response('{"id":"1"}', { status: 200 });
    }) as typeof fetch;
    await resendMailer('re_test', send).sendConfirmation(message);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.resend.com/emails');
    expect(new Headers(calls[0]?.init.headers).get('Authorization')).toBe('Bearer re_test');
    expect(JSON.parse(String(calls[0]?.init.body)).to).toEqual(['ana@example.com']);
  });

  test('throws when Resend refuses, so the subscription keeps nothing', async () => {
    const send = (async () => new Response('{}', { status: 422 })) as typeof fetch;
    await expect(resendMailer('re_test', send).sendConfirmation(message)).rejects.toThrow('422');
  });
});
