/**
 * Sends Precrease email through Resend's HTTP API, from the verified subdomain
 * mail.pablomadrigal.dev (ADR 0010). One request per message, no SDK: the Worker keeps no npm
 * dependencies. Resend's click and open tracking are off for the domain, so the links in an email
 * are the site's own and nothing in it reports back. The messages themselves live in worker/email/.
 */
import { confirmationEmail, type ConfirmationMessage } from './email/confirmation';
import type { BatchMailer } from './delivery';
import type { Mailer } from './newsletter';

export const MAIL_FROM = 'Precrease <precrease@mail.pablomadrigal.dev>';
const RESEND_API = 'https://api.resend.com/emails';
const RESEND_BATCH_API = 'https://api.resend.com/emails/batch';

/** The confirmation as Resend's API takes it. */
export const confirmationRequest = (message: ConfirmationMessage) => ({
  from: MAIL_FROM,
  to: [message.to],
  ...confirmationEmail(message),
});

/** Sends through Resend; throws when Resend doesn't take the email, so the caller keeps nothing. */
export const resendMailer = (apiKey: string, send: typeof fetch = fetch): Mailer => ({
  async sendConfirmation(message) {
    const response = await send(RESEND_API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(confirmationRequest(message)),
    });
    if (!response.ok) throw new Error(`Resend refused the confirmation email (${response.status}).`);
  },
});

/**
 * Sends up to 100 emails in one request (Resend's batch API). The idempotency key makes a retried
 * batch a no-op on Resend's side, so a run that lost the answer doesn't mail anyone twice.
 */
export const resendBatchMailer = (apiKey: string, send: typeof fetch = fetch): BatchMailer => ({
  async sendBatch(emails, key) {
    const response = await send(RESEND_BATCH_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify(emails.map(({ to, ...email }) => ({ from: MAIL_FROM, to: [to], ...email }))),
    });
    if (!response.ok) throw new Error(`Resend refused a batch of ${emails.length} (${response.status}).`);
  },
});

/** One email to one address: the monthly report (worker/report.ts), to Pablo. */
export interface SingleMailer {
  send(email: { to: string; subject: string; html: string; text: string }, key: string): Promise<void>;
}

/** Sends one email; the idempotency key keeps a retried send from arriving twice. */
export const resendSingleMailer = (apiKey: string, send: typeof fetch = fetch): SingleMailer => ({
  async send({ to, ...email }, key) {
    const response = await send(RESEND_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], ...email }),
    });
    if (!response.ok) throw new Error(`Resend refused the report (${response.status}).`);
  },
});
