/**
 * The confirmation email, sent through Resend's HTTP API from the verified subdomain
 * mail.pablomadrigal.dev (ADR 0010). One request per address, no SDK: the Worker keeps no npm
 * dependencies. Resend's click and open tracking are off for the domain, so the link in the email
 * is the Worker's own and nothing in it reports back.
 */
import { fill } from '../src/i18n/template';
import type { Lang, Mailer } from './newsletter';

export const MAIL_FROM = 'Precrease <precrease@mail.pablomadrigal.dev>';
const RESEND_API = 'https://api.resend.com/emails';

interface ConfirmationCopy {
  subject: string;
  greeting: string;
  ask: string;
  button: string;
  until: string;
  signature: string;
}

const COPY: Record<Lang, ConfirmationCopy> = {
  en: {
    subject: 'Confirm your Precrease subscription',
    greeting: 'Hi,',
    ask: 'Someone, hopefully you, asked to get Precrease essays at this address. To confirm, open this link within two days:',
    button: 'Confirm my subscription',
    until: "Until you confirm, nothing else arrives, so if it wasn't you, you can ignore this email.",
    signature: 'Pablo Madrigal, pablomadrigal.dev',
  },
  es: {
    subject: 'Confirma tu suscripción a Precrease',
    greeting: 'Hola:',
    ask: 'Alguien, ojalá tú, pidió recibir los ensayos de Precrease en esta dirección. Para confirmarlo, abre este enlace en los próximos dos días:',
    button: 'Confirmar mi suscripción',
    until: 'Hasta que confirmes, no te llega nada más; si no fuiste tú, puedes ignorar este correo.',
    signature: 'Pablo Madrigal, pablomadrigal.dev',
  },
};

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const TEXT = '{greeting}\n\n{ask}\n\n{url}\n\n{until}\n\n{signature}\n';

const HTML = `<!doctype html>
<html lang="{lang}"><body style="margin:0;padding:24px;background:#f6f4ef;color:#1d1c1a;font:16px/1.55 Georgia,serif">
<div style="max-width:32rem;margin:0 auto;padding:32px;background:#fffdf8;border:1px solid #e4e0d6;border-radius:12px">
<p>{greeting}</p>
<p>{ask}</p>
<p><a href="{url}" style="display:inline-block;padding:12px 20px;background:#1d1c1a;color:#fffdf8;border-radius:999px;text-decoration:none;font:600 15px/1 system-ui,sans-serif">{button}</a></p>
<p style="font-size:14px;color:#5f5b53;word-break:break-all">{url}</p>
<p>{until}</p>
<p style="color:#5f5b53">{signature}</p>
</div>
</body></html>`;

/** The email for one address, as Resend's API takes it. */
export const confirmationEmail = (message: { to: string; lang: Lang; confirmUrl: string }) => {
  const copy = COPY[message.lang];
  const html = Object.fromEntries(Object.entries(copy).map(([key, value]) => [key, escapeHtml(value)]));
  return {
    from: MAIL_FROM,
    to: [message.to],
    subject: copy.subject,
    text: fill(TEXT, { ...copy, url: message.confirmUrl }),
    html: fill(HTML, { ...html, lang: message.lang, url: escapeHtml(message.confirmUrl) }),
  };
};

/** Sends through Resend; throws when Resend doesn't take the email, so the caller keeps nothing. */
export const resendMailer = (apiKey: string, send: typeof fetch = fetch): Mailer => ({
  async sendConfirmation(message) {
    const response = await send(RESEND_API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(confirmationEmail(message)),
    });
    if (!response.ok) throw new Error(`Resend refused the confirmation email (${response.status}).`);
  },
});
