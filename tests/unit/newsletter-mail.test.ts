import { describe, expect, test } from 'vitest';
import { MAIL_FROM, confirmationRequest, resendBatchMailer, resendMailer } from '../../worker/mail';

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

describe('sending a batch through Resend', () => {
  test('posts every email at once, from the Precrease address, with the batch key', async () => {
    const calls: RequestInit[] = [];
    const send = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response('{"data":[]}', { status: 200 });
    }) as typeof fetch;
    const email = { subject: 'S', html: '<p>H</p>', text: 'T', headers: { 'List-Unsubscribe': '<x>' } };
    await resendBatchMailer('re_test', send).sendBatch(
      [
        { to: 'ana@example.com', ...email },
        { to: 'bea@example.com', ...email },
      ],
      'post:',
    );
    expect(new Headers(calls[0]?.headers).get('Idempotency-Key')).toBe('post:');
    const body = JSON.parse(String(calls[0]?.body));
    expect(body.map((item: { to: string[] }) => item.to)).toEqual([['ana@example.com'], ['bea@example.com']]);
    expect(body[0].from).toBe(MAIL_FROM);
    expect(body[0].headers).toEqual({ 'List-Unsubscribe': '<x>' });
  });

  test('throws when Resend refuses the batch, so the send stops where it is', async () => {
    const send = (async () => new Response('{}', { status: 500 })) as typeof fetch;
    await expect(resendBatchMailer('re_test', send).sendBatch([], 'k')).rejects.toThrow('500');
  });
});
