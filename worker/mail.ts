/**
 * Sends Precrease email through Resend's HTTP API, from the verified subdomain
 * mail.pablomadrigal.dev (ADR 0010). One request per message, no SDK: the Worker keeps no npm
 * dependencies. Resend's click and open tracking are off for the domain, so the links in an email
 * are the site's own and nothing in it reports back. The messages themselves live in worker/email/.
 */
import { confirmationEmail, type ConfirmationMessage } from './email/confirmation';
import type { Mailer } from './newsletter';

export const MAIL_FROM = 'Precrease <precrease@mail.pablomadrigal.dev>';
const RESEND_API = 'https://api.resend.com/emails';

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
